import { computed, onScopeDispose, reactive, readonly, ref } from "vue";

export function useTipBatch(send: (amount: string, count: number) => Promise<void>) {
  const amounts = reactive(new Map<string, number>());
  const count = computed(() => Array.from(amounts.values()).reduce((sum, times) => sum + times, 0));
  const sending = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    amounts.clear();
  }

  // 連打の終了と前回の送金完了は、どちらが先でもよい。
  async function sendIfReady() {
    if (sending.value) return;
    sending.value = true;
    try {
      while (timer === undefined) {
        const next = amounts.entries().next();
        if (next.done) break;
        const [amount, times] = next.value;
        amounts.delete(amount);
        await send(amount, times);
      }
    } finally {
      sending.value = false;
    }
  }

  function add(amount: string) {
    amounts.set(amount, (amounts.get(amount) ?? 0) + 1);
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void sendIfReady();
    }, 1000);
  }

  onScopeDispose(cancel);
  return { amounts: readonly(amounts), count, sending: readonly(sending), add, cancel };
}
