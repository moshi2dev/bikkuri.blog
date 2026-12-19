import { afterEach, expect, test, vi } from "vite-plus/test";
import { articleModel, selectedArticleModel } from "./articleModel";

vi.mock("./ai", () => ({ ai: {} }));

const models = [
  { slug: "first", displayName: "First" },
  { slug: "second", displayName: "Second" },
];

afterEach(() => {
  articleModel.value = "";
});

test.each(["", "removed"])(
  "記事生成モデルが未選択または利用不可なら先頭のモデルを使わない (%s)",
  (slug) => {
    articleModel.value = slug;
    expect(selectedArticleModel(models)).toBeUndefined();
  },
);

test("保存した記事生成モデルが一覧にある場合だけ使う", () => {
  articleModel.value = "second";
  expect(selectedArticleModel(models)).toBe("second");
  expect(selectedArticleModel([])).toBeUndefined();
});
