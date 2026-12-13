import { onScopeDispose, readonly, ref } from "vue";

export function useTipBatch(send: (count: number) => Promise<void>) {
  const count = ref(0);
  const sending = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    count.value = 0;
  }

  // 連打の終了と前回の送金完了は、どちらが先でもよい。
  async function sendIfReady() {
    if (sending.value) return;
    sending.value = true;
    try {
      while (timer === undefined && count.value > 0) {
        const total = count.value;
        count.value = 0;
        await send(total);
      }
    } finally {
      sending.value = false;
    }
  }

  function add() {
    count.value++;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void sendIfReady();
    }, 1500);
  }

  onScopeDispose(cancel);
  return { count: readonly(count), sending: readonly(sending), add, cancel };
}
