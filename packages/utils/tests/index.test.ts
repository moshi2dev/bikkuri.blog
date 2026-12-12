import { expect, test } from "vite-plus/test";
import { fn } from "../src/index.ts";

test("関数が日本語の挨拶を返す", () => {
  expect(fn()).toBe("こんにちは、Vite+ です！");
});
