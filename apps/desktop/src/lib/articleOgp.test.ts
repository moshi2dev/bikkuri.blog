import { expect, it } from "vite-plus/test";
import { parseArticleOgp } from "./articleOgp";

const card = { headline: "海沿いの散歩", theme: "ocean" };

it("maps each generated cover to its article even when the reply changes the order", () => {
  const second = { headline: "森の生き物", theme: "forest" };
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
    { index: 0, card: { ...card, theme: "plum" } },
    { index: 10, card },
  ]);
  expect(parseArticleOgp(reply, 1)).toEqual(new Map([[0, card]]));
});

it("rejects model-supplied colors outside the supported palette", () => {
  const reply = JSON.stringify([{ index: 0, card: { ...card, theme: "#123456" } }]);
  expect(() => parseArticleOgp(reply, 1)).toThrow();
});
