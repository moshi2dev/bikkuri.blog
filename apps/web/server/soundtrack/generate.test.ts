import { expect, test, vi } from "vite-plus/test";
import { generateArticle, InvalidArticleError } from "./generate";

test("分割されたJSONを復元して完成したブロックだけを通知する", async () => {
  const publish = vi.fn();
  const article = await generateArticle(
    "mimifuwacc",
    "The verified GitHub profile is https://github.com/mimifuwacc.",
    async (_prompt, delta) => {
      delta?.('{"title":"mimifuwaccの公開プロフィール"}\n{"kind":"par');
      expect(publish).toHaveBeenCalledTimes(1);
      delta?.('agraph","text":"GitHubの公開プロフィールを確認しました。"}\n');
      expect(publish).toHaveBeenCalledTimes(2);
      return "";
    },
    publish,
  );
  expect(article.blocks).toEqual([
    { kind: "paragraph", text: "GitHubの公開プロフィールを確認しました。" },
  ]);
});

test("壊れたブロックを公開せずに生成を終了する", async () => {
  const publish = vi.fn();
  const generate = generateArticle(
    "季節",
    "資料",
    async (_prompt, delta) => {
      delta?.('{"title":"春"}\n{"kind":"list","items":[]}\n');
      return "";
    },
    publish,
  );
  await expect(generate).rejects.toBeInstanceOf(InvalidArticleError);
  expect(publish).toHaveBeenCalledTimes(1);
});
