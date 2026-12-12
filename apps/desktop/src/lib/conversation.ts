import type { Citation } from "./citations";

export type Message = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

export function recentConversation(history: Message[], nextMessage: Message): Message[] {
  // API の上限は 40 件なので、新しい user メッセージを含めて直近 19 往復まで送る。
  const recentTurns = history.reduceRight(
    (state, assistantMessage, index, messages) => {
      if (index % 2 === 0 || state.stopped) return state;
      const userMessage = messages[index - 1];
      const turnCharacters = userMessage.content.length + assistantMessage.content.length;
      if (state.turns.length >= 38 || state.totalCharacters + turnCharacters > 48_000) {
        return { ...state, stopped: true };
      }
      return {
        turns: [userMessage, assistantMessage, ...state.turns],
        totalCharacters: state.totalCharacters + turnCharacters,
        stopped: false,
      };
    },
    { turns: [] as Message[], totalCharacters: nextMessage.content.length, stopped: false },
  );

  return [...recentTurns.turns, nextMessage];
}
