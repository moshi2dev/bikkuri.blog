import { expect, it } from "vite-plus/test";
import { parseArticleOgp } from "./articleOgp";

const card = {
  headline: "海沿いの散歩",
  background: "#123556",
  accent: "#77d7dd",
  icon: "compass",
  motif: "waves",
  layout: "left",
};

it("maps each generated cover to its article even when the reply changes the order", () => {
  const second = {
    ...card,
    headline: "森の生き物",
    background: "#142e27",
    icon: "leaf",
    motif: "links",
    layout: "right",
  };
  const reply = JSON.stringify([
    { index: 1, card: second },
    { index: 0, card },
  ]);
  expect(parseArticleOgp(`\`\`\`json\n${reply}\n\`\`\``, 2)).toEqual(
    new Map([
      [0, card],
      [1, second],
    ]),
  );
});

it("ignores unknown article indexes and duplicate assignments", () => {
  const reply = JSON.stringify([
    { index: 0, card },
    { index: 0, card: { ...card, background: "#331a44" } },
    { index: 10, card },
  ]);
  expect(parseArticleOgp(reply, 1)).toEqual(new Map([[0, card]]));
});

it.each([
  { background: "url(https://example.org/)" },
  { accent: "#abc" },
  { icon: "constructor" },
  { motif: "<svg>" },
])("rejects drawing instructions outside the structured schema (%j)", (invalid) => {
  const reply = JSON.stringify([{ index: 0, card: { ...card, ...invalid } }]);
  expect(() => parseArticleOgp(reply, 1)).toThrow();
});
