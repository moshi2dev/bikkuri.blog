import { expect, test } from "vite-plus/test";
import { renderChatMarkdown } from "./chatMarkdown";

test("回答の Markdown リンクと URL を別タブで開けるようにする", () => {
  const html = renderChatMarkdown(
    "[**資料**](https://example.org/a_(b)?x=1&y=2)\nhttp://example.org",
  );
  expect(html).toContain(
    '<a href="https://example.org/a_(b)?x=1&amp;y=2" target="_blank" rel="noopener noreferrer"><strong>資料</strong></a>',
  );
  expect(html).toContain('href="http://example.org/"');
});

test("見出しやリストを表示し、コード内のリンク記法はそのまま残す", () => {
  const html = renderChatMarkdown("## 手順\n\n- `[例](https://example.org)`");
  expect(html).toContain("<h2>手順</h2>");
  expect(html).toContain("<li><code>[例](https://example.org)</code></li>");
});

test("不正なリンクはラベルだけを残し、生の HTML と外部画像を埋め込まない", () => {
  const html = renderChatMarkdown(
    "[実行](javascript:alert(1)) [相対](/path) [認証](https://user:pass@example.org)\n\n![図](https://example.org/a.png) <img src=x onerror=alert(1)>",
  );
  expect(html).toContain("実行 相対 認証");
  expect(html).not.toContain("<a ");
  expect(html).toContain("図 &lt;img");
  expect(html).not.toContain("<img");
});
