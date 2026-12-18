import { expect, test } from "vite-plus/test";
import { articleStream } from "./articleDocument";

test("途中の章は行が完成するまで待ち、先の章は順に渡す", () => {
  const seen: object[] = [];
  const stream = articleStream((piece) => seen.push(piece));
  stream.push('{"css":"h1{color:red}"}\n{"ht');
  stream.push('ml":"<header>見出し</header>"}\n{"html":"<section>');
  expect(seen).toEqual([{ css: "h1{color:red}" }, { html: "<header>見出し</header>" }]);
  stream.push('本文</section>"}');
  expect(seen).toHaveLength(2);
  stream.finish();
  expect(seen.at(-1)).toEqual({ html: "<section>本文</section>" });
});

test("CSSがない形式と制限を超える入力を拒否する", () => {
  expect(() => articleStream(() => {}).push('{"html":"<section>本文</section>"}\n')).toThrow();
  expect(() => articleStream(() => {}).push("x".repeat(48_001))).toThrow();
});
