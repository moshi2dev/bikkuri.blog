<script setup lang="ts">
import { ref } from "vue";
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

const recipient = import.meta.env.VITE_TIP_RECIPIENT_ADDRESS;
const amount = import.meta.env.VITE_TIP_AMOUNT_JPYC;
const token = import.meta.env.VITE_JPYC_CONTRACT_ADDRESS;
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
const pending = ref(false);
const message = ref("");
const transaction = ref("");

async function sendTip() {
  if (pending.value) return;
  pending.value = true;
  message.value = "";
  transaction.value = "";
  try {
    if (
      !projectId ||
      !isAddress(recipient ?? "") ||
      recipient === zeroAddress ||
      !isAddress(token ?? "") ||
      token === zeroAddress ||
      !amount ||
      !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)
    ) {
      throw new Error("投げ銭の設定を確認してください。");
    }
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    const provider = await EthereumProvider.init({
      projectId,
      chains: [polygon.id],
      showQrModal: true,
    });
    await provider.connect();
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
    const hash = await wallet.writeContract({
      account,
      address: token,
      abi: erc20Abi,
      functionName: "transfer",
      args: [recipient, value],
    });
    transaction.value = hash;
    message.value = "送金の確定を待っています。";
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error("送金に失敗しました。");
    message.value = "びっくりバンを送金しました。";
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
</script>

<template>
  <section>
    <p v-if="recipient && amount">{{ amount }} JPYC を {{ recipient }} に送金します。</p>
    <button type="button" :disabled="pending" @click="sendTip">びっくりバン</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </section>
</template>
