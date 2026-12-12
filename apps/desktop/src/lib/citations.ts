export type Citation = {
  startIndex: number;
  endIndex: number;
  url: string;
  title: string;
};

export type MessageSegment = { text: string; url?: string; title?: string };

export function messageSegments(content: string, citations: Citation[] = []): MessageSegment[] {
  const segments = [...citations]
    .sort((left, right) => left.startIndex - right.startIndex)
    .reduce(
      (state, citation) => {
        const start = Math.max(state.cursor, citation.startIndex);
        const end = Math.min(content.length, citation.endIndex);
        if (start >= end) return state;
        return {
          cursor: end,
          segments: [
            ...state.segments,
            ...(start > state.cursor ? [{ text: content.slice(state.cursor, start) }] : []),
            {
              text: content.slice(start, end),
              url: citation.url,
              title: citation.title,
            },
          ],
        };
      },
      { cursor: 0, segments: [] as MessageSegment[] },
    );

  return [
    ...segments.segments,
    ...(segments.cursor < content.length ? [{ text: content.slice(segments.cursor) }] : []),
  ];
}
