<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import {
  createPublicClient,
  createWalletClient,
  custom,
  erc20Abi,
  http,
  isAddress,
  parseUnits,
  zeroAddress,
} from "viem";
import { polygon } from "viem/chains";
import { hasTipTransfer, tipRequestError } from "../lib/tip";
import type { EthereumProvider } from "@walletconnect/ethereum-provider";

const recipient = import.meta.env.VITE_TIP_RECIPIENT_ADDRESS;
const amount = import.meta.env.VITE_TIP_AMOUNT_JPYC;
const token = import.meta.env.VITE_JPYC_CONTRACT_ADDRESS;
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
const pending = ref(false);
const message = ref("");
const transaction = ref("");
const connected = ref(false);
let provider: EthereumProvider | undefined;

function handleDisconnect() {
  connected.value = false;
  if (!pending.value) message.value = "ウォレットの接続が切れました。";
}

onUnmounted(() => provider?.removeListener("disconnect", handleDisconnect));

async function connectWallet() {
  if (pending.value || connected.value) return;
  pending.value = true;
  message.value = "ウォレットに接続しています。";
  try {
    if (!projectId) {
      message.value = "WalletConnect の Project ID を確認してください。";
      return;
    }
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    provider ??= await EthereumProvider.init({
      projectId,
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
  } catch {
    message.value = "ウォレットに接続できませんでした。";
  } finally {
    pending.value = false;
  }
}

async function sendTip() {
  if (pending.value || !connected.value) return;
  if (!provider?.session) {
    handleDisconnect();
    return;
  }
  pending.value = true;
  message.value = "";
  transaction.value = "";
  try {
    if (
      !isAddress(recipient ?? "") ||
      recipient === zeroAddress ||
      !isAddress(token ?? "") ||
      token === zeroAddress ||
      !amount ||
      !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)
    ) {
      throw new Error("投げ銭の設定を確認してください。");
    }
    const wallet = createWalletClient({ chain: polygon, transport: custom(provider) });
    const client = createPublicClient({ chain: polygon, transport: http() });
    const [account] = await wallet.getAddresses();
    if (!account) throw new Error("ウォレットのアカウントを選択してください。");
    if ((await wallet.getChainId()) !== polygon.id)
      throw new Error("Polygon に切り替えてください。");
    const decimals = await client.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "decimals",
    });
    if ((amount.split(".")[1]?.length ?? 0) > decimals)
      throw new Error("金額の小数桁数が多すぎます。");
    const value = parseUnits(amount, decimals);
    if (value <= 0n) throw new Error("金額は 0 より大きくしてください。");
    message.value = "ウォレットで送金を承認してください。";
    let hash;
    try {
      hash = await wallet.writeContract({
        account,
        address: token,
        abi: erc20Abi,
        functionName: "transfer",
        args: [recipient, value],
      });
    } catch (error) {
      message.value = await tipRequestError(error, () => {
        message.value = "送金依頼が拒否されました。手数料用の POL 残高を確認しています。";
        return client.getBalance({ address: account });
      });
      return;
    }
    transaction.value = hash;
    message.value = "送金の確定を待っています。";
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      message.value = "送金に失敗しました。";
      return;
    }
    const transferred = hasTipTransfer(receipt, token, account, recipient, value);
    message.value = transferred
      ? "びっくりバンを送金しました。"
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
  if (!provider || pending.value) return;
  pending.value = true;
  try {
    if (provider.session) await provider.disconnect();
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
    <p v-if="recipient && amount">Polygon で {{ amount }} JPYC を {{ recipient }} に送金します。</p>
    <button v-if="!connected" type="button" :disabled="pending" @click="connectWallet">
      ウォレットを接続
    </button>
    <button v-else type="button" :disabled="pending" @click="disconnectWallet">
      ウォレットを変更
    </button>
    <button type="button" :disabled="pending || !connected" @click="sendTip">びっくりバン</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </section>
</template>
