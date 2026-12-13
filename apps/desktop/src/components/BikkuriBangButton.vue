<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import { createPublicClient, createWalletClient, custom, erc20Abi, formatUnits, http } from "viem";
import { anvil, polygon } from "viem/chains";
import { connectAnvil, mockJpyc, testRecipient } from "../lib/anvil";
import {
  createTipBatch,
  formatTipTotal,
  hasTipTransfer,
  tipAmount,
  tipRequestError,
  tipSettings,
  walletConnectProjectId,
} from "../lib/tip";
import * as v from "valibot";
import type { EthereumProvider } from "@walletconnect/ethereum-provider";

const local = import.meta.env.DEV && import.meta.env.VITE_TIP_NETWORK === "anvil";
const chain = local ? anvil : polygon;
const recipient = local ? testRecipient : import.meta.env.VITE_TIP_RECIPIENT_ADDRESS;
const amount = import.meta.env.VITE_TIP_AMOUNT_JPYC || (local ? "10" : "");
const currency = local ? "模擬 JPYC" : "JPYC";
const token = local ? mockJpyc : import.meta.env.VITE_JPYC_CONTRACT_ADDRESS;
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
const pending = ref(false);
const message = ref("");
const transaction = ref("");
const connected = ref(false);
let testWallet: Awaited<ReturnType<typeof connectAnvil>> | undefined;
let provider: EthereumProvider | undefined;
const batch = createTipBatch(sendTip);

function handleDisconnect() {
  batch.cancel();
  connected.value = false;
  if (!pending.value) message.value = "ウォレットの接続が切れました。";
}

onUnmounted(() => {
  batch.cancel();
  provider?.removeListener("disconnect", handleDisconnect);
});

async function connectWallet() {
  if (pending.value || connected.value) return;
  pending.value = true;
  message.value = "ウォレットに接続しています。";
  try {
    if (local) {
      testWallet = await connectAnvil();
      connected.value = true;
      message.value = "Anvil のテスト口座に接続しました。";
      return;
    }
    const parsedProjectId = v.safeParse(walletConnectProjectId, projectId);
    if (!parsedProjectId.success) {
      message.value = "WalletConnect の Project ID を確認してください。";
      return;
    }
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    provider ??= await EthereumProvider.init({
      projectId: parsedProjectId.output,
      chains: [polygon.id],
      showQrModal: true,
    });
    if (!provider.session) await provider.connect();
    if (!provider.session) {
      message.value = "ウォレットに接続できませんでした。";
      return;
    }
    provider.once("disconnect", handleDisconnect);
    connected.value = true;
    message.value = "ウォレットに接続しました。";
  } catch (error) {
    message.value =
      local && error instanceof Error ? error.message : "ウォレットに接続できませんでした。";
  } finally {
    pending.value = false;
  }
}

function queueTip() {
  if (pending.value || !connected.value) return;
  transaction.value = "";
  const count = batch.add();
  const total = formatTipTotal(amount, count);
  message.value = total
    ? `びっくりバン ${count} 回分（${total} ${currency}）をまとめて送金します。`
    : "投げ銭の設定を確認してください。";
}

async function sendTip(count: number) {
  if (pending.value || !connected.value) return;
  const wallet = local
    ? testWallet
    : provider?.session
      ? createWalletClient({ chain: polygon, transport: custom(provider) })
      : undefined;
  if (!wallet) {
    handleDisconnect();
    return;
  }
  pending.value = true;
  message.value = `${count} 回分の送金を準備しています。`;
  try {
    const settings = v.safeParse(tipSettings, { recipient, token, amount });
    if (!settings.success) {
      throw new Error("投げ銭の設定を確認してください。");
    }
    const { recipient: recipientAddress, token: tokenAddress } = settings.output;
    const client = createPublicClient({ chain, transport: http() });
    const [account] = await wallet.getAddresses();
    if (!account) throw new Error("ウォレットのアカウントを選択してください。");
    if ((await wallet.getChainId()) !== chain.id)
      throw new Error(`${chain.name} に切り替えてください。`);
    const decimals = await client.readContract({
      address: tokenAddress,
      abi: erc20Abi,
      functionName: "decimals",
    });
    const value = v.parse(tipAmount(decimals), settings.output.amount) * BigInt(count);
    const total = `${count} 回分（${formatUnits(value, decimals)} ${currency}）`;
    message.value = local
      ? `Anvil で${total}を送金しています。`
      : `ウォレットで${total}の送金を承認してください。`;
    const hash = await wallet
      .writeContract({
        account,
        address: tokenAddress,
        abi: erc20Abi,
        functionName: "transfer",
        args: [recipientAddress, value],
      })
      .catch(async (error: unknown) => {
        if (local) throw error;
        message.value = await tipRequestError(error, () => {
          message.value = "送金依頼が拒否されました。手数料用の POL 残高を確認しています。";
          return client.getBalance({ address: account });
        });
      });
    if (!hash) return;
    transaction.value = hash;
    message.value = "送金の確定を待っています。";
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      message.value = "送金に失敗しました。";
      return;
    }
    const transferred = hasTipTransfer(receipt, tokenAddress, account, recipientAddress, value);
    message.value = transferred
      ? `びっくりバン ${total}を送金しました。`
      : "送金を確認できませんでした。トランザクションを確認してください。";
  } catch (error) {
    message.value = transaction.value
      ? "送金の状態を確認してください。"
      : error instanceof Error
        ? error.message
        : "送金に失敗しました。";
  } finally {
    pending.value = false;
  }
}
async function disconnectWallet() {
  if (pending.value) return;
  batch.cancel();
  pending.value = true;
  try {
    if (provider?.session) await provider.disconnect();
    testWallet = undefined;
    connected.value = false;
    message.value = "ウォレットの接続を解除しました。";
  } catch {
    message.value = "ウォレットの接続を解除できませんでした。";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section>
    <p v-if="local">
      Anvil（開発用）で 1 回あたり {{ amount }} 模擬 JPYC を {{ recipient }} に送金します。
    </p>
    <p v-else-if="recipient && amount">
      Polygon で 1 回あたり {{ amount }} JPYC を {{ recipient }} に送金します。
    </p>
    <button v-if="!connected" type="button" :disabled="pending" @click="connectWallet">
      {{ local ? "テスト口座に接続" : "ウォレットを接続" }}
    </button>
    <button v-else type="button" :disabled="pending" @click="disconnectWallet">
      {{ local ? "テスト口座を切断" : "ウォレットを変更" }}
    </button>
    <button type="button" :disabled="pending || !connected" @click="queueTip">びっくりバン</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </section>
</template>
