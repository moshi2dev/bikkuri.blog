import { computed, inject, onUnmounted, provide, ref, watch, type InjectionKey } from "vue";
import { useToast } from "primevue/usetoast";
import { useTipBatch } from "./useTipBatch";
import {
  createPublicClient,
  createWalletClient,
  custom,
  isAddressEqual,
  erc20Abi,
  formatUnits,
  http,
} from "viem";
import { anvil, polygonAmoy } from "viem/chains";
import { connectAnvil, testBang, mockJpyc } from "../lib/anvil";
import {
  tipCalls,
  tipChain,
  tipDeploymentBlock,
  bangPrices,
  connectWalletSession,
  formatTipTotal,
  hasTipTransfer,
  tipAddress,
  tipAmount,
  tipSenderPubkey,
  tipRequestError,
  tipSettings,
  walletConnectProjectId,
  walletRejectionCode,
} from "../lib/tip";
import type { Article } from "../lib/articles";
import { nostrPubkey } from "../lib/author";
import { bikkuriBangAbi } from "../lib/bikkuriBangAbi";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { tipBreakdown, readTipHistory, waitForTipBlock } from "../lib/tipHistory";
import { session } from "../lib/session";
import * as v from "valibot";
import type { Address, Hex, WalletClient, Transport, Chain } from "viem";
import type { EthereumProvider } from "@walletconnect/ethereum-provider";

function createBikkuriBang() {
  const toast = useToast();
  const chain = tipChain(import.meta.env.VITE_TIP_NETWORK, import.meta.env.DEV);
  const client = chain && createPublicClient({ chain, transport: http() });
  const local = chain === anvil;
  const amoy = chain === polygonAmoy;
  const historyUrl = import.meta.env.VITE_TIP_HISTORY_RPC_URL?.trim();
  const historyClient =
    chain && !local && historyUrl
      ? createPublicClient({ chain, transport: http(historyUrl) })
      : client;
  const token = local
    ? mockJpyc
    : amoy
      ? import.meta.env.VITE_AMOY_JPYC_ADDRESS
      : import.meta.env.VITE_JPYC_CONTRACT_ADDRESS;
  const bang = local
    ? testBang
    : amoy
      ? import.meta.env.VITE_AMOY_BIKKURI_BANG_ADDRESS
      : import.meta.env.VITE_BIKKURI_BANG_ADDRESS;
  const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
  const pending = ref(false);
  const walletMessage = ref("");
  const tipMessage = ref("");
  const transaction = ref("");
  const confirmedTipVersion = ref(0);
  const connected = ref(false);
  let testWallet: Awaited<ReturnType<typeof connectAnvil>> | undefined;
  let provider: Awaited<ReturnType<typeof EthereumProvider.init>> | undefined;
  const { amounts, count, sending, add: enqueue, cancel } = useTipBatch(sendTip);
  const queuedTotal = computed(() => formatTipTotal(amounts));

  let revision = 0;
  let tipRevision = 0;
  let lastTip: { articleKey: Hex; blockNumber: bigint } | undefined;
  let queuedArticle: { tipKey: Hex; tipRecipient: Address } | undefined;

  async function readArticleTipCount(articleKey: Hex, blockNumber?: bigint) {
    const rpc = blockNumber === undefined ? client : historyClient;
    if (!rpc) throw new Error("投げ銭のネットワークを確認してください。");
    return rpc.readContract({
      address: v.parse(tipAddress, bang),
      abi: bikkuriBangAbi,
      functionName: "tipCount",
      args: [articleKey],
      blockNumber,
    });
  }

  async function readArticleTipBreakdown(
    articleKey: Hex,
    recipient: Address,
    signal: AbortSignal,
    onDelayed: () => void,
  ) {
    if (!historyClient || !chain) throw new Error("投げ銭のネットワークを確認してください。");
    const address = v.parse(tipAddress, bang);
    if (historyClient !== client && (await historyClient.getChainId()) !== chain.id)
      throw new Error("履歴取得用 RPC のネットワークを確認してください。");
    const deployment = local
      ? 0n
      : v.parse(
          tipDeploymentBlock,
          amoy
            ? import.meta.env.VITE_AMOY_BIKKURI_BANG_DEPLOY_BLOCK
            : import.meta.env.VITE_BIKKURI_BANG_DEPLOY_BLOCK,
        );
    const tokenAddress = v.parse(tipAddress, token);
    const blockTag = local ? "latest" : "finalized";
    const lastTipBlock = lastTip?.articleKey === articleKey ? lastTip.blockNumber : 0n;
    const head = await waitForTipBlock(
      async () => (await historyClient.getBlock({ blockTag })).number,
      lastTipBlock,
      signal,
      onDelayed,
    );
    const total = await readArticleTipCount(articleKey, head);
    if (total === 0n) return { total, colors: [] };

    const [transactions, configured] = await Promise.all([
      readTipHistory(
        deployment,
        head,
        total,
        (blockNumber) => {
          signal.throwIfAborted();
          return readArticleTipCount(articleKey, blockNumber);
        },
        async (fromBlock, toBlock) => {
          signal.throwIfAborted();
          const logs = await historyClient.getContractEvents({
            address,
            abi: bikkuriBangAbi,
            eventName: "TipBatchRecorded",
            args: { articleEventId: articleKey },
            fromBlock,
            toBlock,
            strict: true,
          });
          return logs.filter((log) => !log.removed);
        },
      ),
      historyClient.readContract({
        address,
        abi: bikkuriBangAbi,
        functionName: "token",
        blockNumber: head,
      }),
    ]);
    if (!isAddressEqual(configured, tokenAddress)) throw new Error("JPYC の設定が一致しません。");
    const decimals = await historyClient.readContract({
      address: tokenAddress,
      abi: erc20Abi,
      functionName: "decimals",
      blockNumber: head,
    });
    return tipBreakdown(
      transactions,
      (hash) => {
        signal.throwIfAborted();
        return historyClient.getTransactionReceipt({ hash });
      },
      {
        articleKey,
        recipient,
        token: tokenAddress,
        bang: address,
        decimals,
      },
    );
  }

  function add({ tipKey, tipRecipient }: Article, amount: (typeof bangPrices)[number]["amount"]) {
    if (!tipKey || !tipRecipient) return;
    if (queuedArticle?.tipKey !== tipKey || queuedArticle.tipRecipient !== tipRecipient) {
      tipRevision++;
      cancel();
    }
    queuedArticle = { tipKey, tipRecipient };
    enqueue(amount);
  }

  function leaveArticle() {
    tipRevision++;
    queuedArticle = undefined;
    cancel();
    if (!sending.value) {
      tipMessage.value = "";
      transaction.value = "";
    }
  }
  function walletChanged() {
    revision++;
    cancel();
    walletMessage.value = "ウォレットの口座またはチェーンが変わりました。";
  }

  function handleDisconnect() {
    revision++;
    provider?.removeListener("accountsChanged", walletChanged);
    provider?.removeListener("chainChanged", walletChanged);
    cancel();
    connected.value = false;
    if (!pending.value) walletMessage.value = "ウォレットの接続が切れました。";
  }

  function resetWallet() {
    handleDisconnect();
    provider?.removeListener("disconnect", handleDisconnect);
    testWallet = undefined;
    walletMessage.value = "";
  }

  watch(
    () => session.value.connected,
    (signedIn) => {
      if (!signedIn) resetWallet();
    },
  );
  onUnmounted(resetWallet);

  async function connectWallet() {
    if (!chain || pending.value || connected.value) return;
    pending.value = true;
    walletMessage.value = "ウォレットに接続しています。";
    const start = revision;
    try {
      if (local) {
        testWallet = await connectAnvil();
        if (start !== revision) return;
        connected.value = true;
        walletMessage.value = "Anvil のテスト口座に接続しました。";
        return;
      }
      const parsedProjectId = v.safeParse(walletConnectProjectId, projectId);
      if (!parsedProjectId.success) {
        walletMessage.value = "WalletConnect の Project ID を確認してください。";
        return;
      }
      const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
      provider ??= await EthereumProvider.init({
        projectId: parsedProjectId.output,
        chains: [chain.id],
        showQrModal: true,
      });
      if (start !== revision) return;
      await connectWalletSession(provider);
      if (start !== revision) return;
      if (!provider.session) {
        walletMessage.value = "ウォレットに接続できませんでした。";
        return;
      }
      provider.on("accountsChanged", walletChanged);
      provider.on("chainChanged", walletChanged);
      provider.once("disconnect", handleDisconnect);
      connected.value = true;
      walletMessage.value = "ウォレットに接続しました。";
    } catch (error) {
      walletMessage.value =
        local && error instanceof Error ? error.message : "ウォレットに接続できませんでした。";
    } finally {
      pending.value = false;
    }
  }

  async function sendTip(amount: string, times: number) {
    if (!queuedArticle || !chain || !client || pending.value || !connected.value) return;
    const { tipKey: articleKey, tipRecipient: recipient } = queuedArticle;
    const wallet: WalletClient<Transport, Chain> | undefined = local
      ? testWallet
      : provider?.session
        ? createWalletClient({ chain, transport: custom(provider) })
        : undefined;
    if (!wallet) {
      handleDisconnect();
      return;
    }
    transaction.value = "";
    tipMessage.value = `${times} 回分の送金を準備しています。`;
    const start = revision;
    const articleStart = tipRevision;
    let outcomeUnknown = false;
    let approvalPending = false;
    let requesting = false;
    try {
      const settings = v.safeParse(tipSettings, { recipient, token, bang, amount });
      if (!settings.success) {
        throw new Error(
          amoy
            ? "Amoy のテスト用 JPYC とびっくりバンのアドレス、送金先、金額を確認してください。"
            : "投げ銭の設定を確認してください。",
        );
      }
      const { recipient: recipientAddress, token: tokenAddress, bang: contract } = settings.output;
      const [account] = await wallet.getAddresses();
      if (!account) throw new Error("ウォレットのアカウントを選択してください。");
      const checkWallet = async () => {
        const [current] = await wallet.getAddresses();
        const network = await wallet.getChainId();
        if (articleStart !== tipRevision) throw new Error("記事を離れたため送金を中断しました。");
        if (
          !connected.value ||
          start !== revision ||
          !current ||
          !isAddressEqual(account, current) ||
          network !== chain.id
        ) {
          cancel();
          throw new Error(`接続口座と ${chain.name} への接続を確認してください。`);
        }
      };
      await checkWallet();
      if (isAddressEqual(account, recipientAddress)) throw new Error("自分には送金できません。");
      const configured = await client.readContract({
        address: contract,
        abi: bikkuriBangAbi,
        functionName: "token",
      });
      if (!isAddressEqual(configured, tokenAddress)) throw new Error("JPYC の設定が一致しません。");
      await readArticleTipCount(articleKey).catch(() => {
        throw new Error("送金コントラクトの回数記録機能を確認できませんでした。");
      });
      const decimals = await client.readContract({
        address: tokenAddress,
        abi: erc20Abi,
        functionName: "decimals",
      });
      if (!connected.value) return;
      const unitAmount = v.parse(tipAmount(decimals), settings.output.amount);
      const value = unitAmount * BigInt(times);
      const totalJpyc = `${formatUnits(value, decimals)} JPYC`;
      const total = `${times} 回分（${totalJpyc}）`;
      const senderPubkey = await nostrPubkey().catch((error) => {
        throw new Error(getErrorMessage(error, ERROR_CODES.ARTICLE_KEY_FAILED));
      });
      const batch = {
        articleKey,
        senderPubkey: v.parse(tipSenderPubkey, senderPubkey),
        unitAmount,
        count: BigInt(times),
      };
      const allowance = () =>
        client.readContract({
          address: tokenAddress,
          abi: erc20Abi,
          functionName: "allowance",
          args: [account, contract],
        });
      const calls = tipCalls(tokenAddress, contract, recipientAddress, await allowance(), batch);
      const methods = provider?.session?.namespaces.eip155?.methods ?? [];
      const canBatch =
        calls.length > 1 &&
        ["wallet_getCapabilities", "wallet_sendCalls", "wallet_getCallsStatus"].every((m) =>
          methods.includes(m),
        );
      const capabilities = canBatch
        ? await wallet.getCapabilities({ account, chainId: chain.id }).catch(() => undefined)
        : undefined;
      let hash;
      if (capabilities?.atomic?.status === "supported") {
        await checkWallet();
        tipMessage.value = `${total}の利用枠変更と送金をまとめて承認してください。`;
        outcomeUnknown = true;
        requesting = true;
        const { id } = await wallet.sendCalls({ account, calls, forceAtomic: true });
        requesting = false;
        tipMessage.value = `${total}の一括処理の確定を待っています。`;
        const result = await wallet.waitForCallsStatus({ id });
        if (result.status === "failure" && result.statusCode < 600) {
          outcomeUnknown = false;
          throw new Error("一括処理に失敗しました。");
        }
        hash = result.receipts?.at(-1)?.transactionHash;
        if (!hash || result.status !== "success")
          throw new Error("一括処理の結果を確認できませんでした。");
      } else {
        for (const [index, call] of calls.entries()) {
          await checkWallet();
          const approve = index < calls.length - 1;
          const action = !approve
            ? `${total}の送金`
            : index === calls.length - 2
              ? `${total}の利用枠設定`
              : "利用枠のゼロへの変更";
          tipMessage.value = local
            ? `Anvil で${action}を実行しています。`
            : `ウォレットで${action}を承認してください。`;
          transaction.value = "";
          outcomeUnknown = true;
          requesting = true;
          hash = await wallet.sendTransaction({ ...call, account, chain });
          requesting = false;
          transaction.value = hash;
          tipMessage.value = `${action}の確定を待っています。`;
          if (!approve) break;
          const receipt = await client.waitForTransactionReceipt({ hash });
          outcomeUnknown = false;
          if (receipt.status !== "success") throw new Error("利用枠を変更できませんでした。");
          approvalPending = index === calls.length - 2;
          if ((await allowance()) !== (approvalPending ? value : 0n))
            throw new Error("利用枠が依頼と一致しません。");
        }
      }
      if (!hash) throw new Error("送金を確認できませんでした。");
      transaction.value = hash;
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status === "reverted") {
        outcomeUnknown = false;
        throw new Error("送金に失敗しました。");
      }
      const transferred = hasTipTransfer(
        receipt,
        tokenAddress,
        contract,
        account,
        recipientAddress,
        batch,
      );
      outcomeUnknown = !transferred;
      if (transferred) {
        approvalPending = false;
        lastTip = { articleKey, blockNumber: receipt.blockNumber };
        confirmedTipVersion.value++;
        tipMessage.value = "";
        toast.add({
          group: "bikkuri-bang",
          severity: "success",
          summary: "びっくりバンを送りました",
          detail: `${totalJpyc}（${times} 回分）`,
          life: 5000,
        });
      } else {
        tipMessage.value = "送金を確認できませんでした。トランザクションを確認してください。";
      }
    } catch (error) {
      if (requesting && walletRejectionCode(error)) {
        outcomeUnknown = false;
        tipMessage.value = await tipRequestError(
          error,
          async () => {
            const [account] = await wallet.getAddresses();
            return client.getBalance({ address: account });
          },
          chain.name,
        );
      } else {
        tipMessage.value = outcomeUnknown
          ? "取引結果を確認できませんでした。ウォレットの履歴を確認してください。"
          : error instanceof Error
            ? error.message
            : "送金に失敗しました。";
      }
    } finally {
      if (approvalPending) tipMessage.value += " 承認済みの利用枠が残っている可能性があります。";
      if (outcomeUnknown && count.value) {
        tipMessage.value += ` 送金結果が不明なため、待機中の ${count.value} 回分は取り消しました。`;
        cancel();
      }
    }
  }
  async function disconnectWallet() {
    if (pending.value || sending.value) return;
    cancel();
    pending.value = true;
    try {
      if (provider?.session) await provider.disconnect();
      resetWallet();
      walletMessage.value = "ウォレットの接続を解除しました。";
    } catch {
      walletMessage.value = "ウォレットの接続を解除できませんでした。";
    } finally {
      pending.value = false;
    }
  }

  return {
    chain,
    local,
    pending,
    connected,
    sending,
    walletMessage,
    connectWallet,
    disconnectWallet,
    count,
    queuedTotal,
    tipMessage,
    transaction,
    confirmedTipVersion,
    readArticleTipBreakdown,
    add,
    leaveArticle,
  };
}

const bikkuriBangKey: InjectionKey<ReturnType<typeof createBikkuriBang>> = Symbol("bikkuriBang");

export function provideBikkuriBang() {
  provide(bikkuriBangKey, createBikkuriBang());
}

export function useBikkuriBang() {
  const bikkuriBang = inject(bikkuriBangKey);
  if (!bikkuriBang) throw new Error("びっくりバンが初期化されていません。");
  return bikkuriBang;
}
