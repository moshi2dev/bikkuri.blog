export type Message = {
  role: "user" | "assistant";
  content: string;
};

export function recentConversation(
  history: Message[],
  nextMessage: Message,
  context?: Message,
): Message[] {
  // アプリ側で、新しい質問と直近 19 往復を 48,000 UTF-16 コード単位以内に絞る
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
    {
      turns: [] as Message[],
      totalCharacters: nextMessage.content.length + (context?.content.length ?? 0),
      stopped: false,
    },
  );

  return [...(context ? [context] : []), ...recentTurns.turns, nextMessage];
}
