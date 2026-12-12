import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";

const models = [
  { slug: "astra", displayName: "GPT-6.3-Astra" },
  { slug: "mini", displayName: "GPT-5.4 mini" },
  { slug: "standard", displayName: "GPT-5.4" },
  { slug: "fast", displayName: "GPT-5.4 Fast" },
];

async function screenshot(page: Page, file: string) {
  const directory = process.env.PLAYWRIGHT_SCREENSHOT_DIR;
  if (directory) await page.screenshot({ path: join(directory, file), animations: "disabled" });
}

async function openComposer(page: Page) {
  await Promise.all([
    page.route("**/api/chatgpt/session", (route) =>
      route.fulfill({
        json: { connected: true, email: "editor@example.test", canRunPrompts: true },
      }),
    ),
    page.route("**/api/chatgpt/models", (route) => route.fulfill({ json: { models } })),
    page.route("**/api/auth/osu/session", (route) =>
      route.fulfill({ json: { profile: { id: 1, username: "譜面エディター" }, available: true } }),
    ),
    page.route("**/api/chatgpt/avatar", (route) => route.fulfill({ json: { url: null } })),
    page.route("**/api/auth/osu/avatar", (route) =>
      route.fulfill({ json: { url: "https://a.ppy.sh/1" } }),
    ),
    page.route("https://a.ppy.sh/1", (route) =>
      route.fulfill({ path: "e2e/fixtures/account-avatar.png", contentType: "image/png" }),
    ),
  ]);
  await page.goto("/");
  await page.getByRole("heading", { name: "記事を生成" }).waitFor();
  await expect(page.getByRole("button", { name: "GPT-6.3-Astra" })).toBeVisible();
}

async function chooseMini(page: Page) {
  await page.getByRole("button", { name: "GPT-6.3-Astra" }).click();
  const search = page.getByRole("combobox", { name: "モデルを検索" });
  await search.fill("mini");
  await expect(page.getByRole("option")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const trigger = page.getByRole("button", { name: "GPT-5.4 mini" });
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
}

function sampleAudio() {
  const rate = 8000;
  const audio = Buffer.alloc(44 + rate * 4, 128);
  audio.write("RIFF", 0);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(rate, 24);
  audio.writeUInt32LE(rate, 28);
  audio.writeUInt16LE(1, 32);
  audio.writeUInt16LE(8, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  return audio;
}

test("generates an article with the chosen model and starts its playlist", async ({ page }) => {
  await openComposer(page);
  await chooseMini(page);
  await page.getByRole("button", { name: "GPT-5.4 mini" }).click();
  const updated = page.waitForResponse("**/api/chatgpt/models");
  await page.getByRole("button", { name: "モデル一覧を更新" }).click();
  await updated;
  await expect(page.getByRole("option", { name: "GPT-5.4 mini" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("button", { name: "閉じる" }).click();
  const tracks = [
    { id: 10, title: "春", artist: "演奏者", maxPp: null, cover: null },
    { id: 11, title: "夏", artist: "演奏者", maxPp: null, cover: null },
  ];
  await page.route(/\/api\/auth\/osu\/soundtrack\/articles\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/select")) return route.fulfill({ json: { tracks } });
    if (pathname.endsWith("/audio")) {
      return route.fulfill({ contentType: "audio/wav", body: sampleAudio() });
    }
    if (pathname.endsWith("/timeline/10")) return route.fulfill({ json: { timelines: [] } });
    expect(route.request().postDataJSON()).toEqual({ topic: "季節の音楽", model: "mini" });
    await route.fulfill({
      contentType: "text/event-stream",
      body: [
        { type: "sources", sources: [{ title: "音楽の資料", url: "https://example.org/" }] },
        { type: "title", title: "季節の音楽" },
        { type: "block", block: { kind: "paragraph", text: "季節に合う音楽を紹介します。" } },
        { type: "complete" },
      ]
        .map((event) => `data: ${JSON.stringify(event)}\n\n`)
        .join(""),
    });
  });
  await page.getByRole("textbox", { name: "テーマ" }).fill("季節の音楽");
  await screenshot(page, "composer-desktop.png");
  await page.getByRole("button", { name: "記事を生成" }).click();
  await expect(page.getByRole("heading", { name: "季節の音楽" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "プレイリスト" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "再生プレーヤー" }).getByRole("button", { name: "一時停止" }),
  ).toBeVisible();
});

test("the narrow composer has no double ring and the model palette supports tab, arrows and Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await openComposer(page);
  const topic = page.getByRole("textbox", { name: "テーマ" });
  await topic.click();
  await expect(topic).toBeFocused();
  await expect(topic).toHaveCSS("outline-style", "none");
  await expect(topic).toHaveCSS("border-top-width", "0px");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "GPT-6.3-Astra" })).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const bounds = await dialog.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(390);
  const search = page.getByRole("combobox", { name: "モデルを検索" });
  await expect(search).toBeFocused();
  await screenshot(page, "model-picker-mobile.png");
  await search.press("ArrowDown");
  const active = await search.getAttribute("aria-activedescendant");
  expect(active).toBeTruthy();
  await expect(page.getByRole("option", { name: "GPT-5.4 mini" })).toHaveAttribute(
    "id",
    active ?? "",
  );
  await search.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "GPT-6.3-Astra" })).toBeFocused();
  const account = page.getByText("アカウント", { exact: true });
  await account.focus();
  await expect(account).toHaveCSS("outline-style", "none");
  await account.press("Enter");
  await expect(page.getByRole("button", { name: "osu!からサインアウト" })).toBeVisible();
  await expect(page.locator('img[src="https://a.ppy.sh/1"]')).toBeVisible();
});

for (const provider of [
  { name: "osu!", signOut: "/api/auth/osu/sign-out", account: "譜面エディター" },
  { name: "ChatGPT", signOut: "/api/chatgpt/sign-out", account: "editor@example.test" },
]) {
  test(`${provider.name} asks for confirmation before signing out`, async ({ page }) => {
    const requests: string[] = [];
    await page.route(/\/api\/(?:chatgpt|auth\/osu)\/sign-out$/, async (route) => {
      requests.push(new URL(route.request().url()).pathname);
      await route.fulfill({
        json: { profile: null, connected: false, remoteRevocationConfirmed: true },
      });
    });
    await openComposer(page);
    await page.getByText("アカウント", { exact: true }).click();
    await expect(page.getByText(provider.account, { exact: true })).toBeVisible();
    await expect(page.locator('img[src="https://a.ppy.sh/1"]')).toBeVisible();
    await expect(page.getByRole("img", { name: "osu!", exact: true })).toHaveCount(0);
    await expect(page.getByRole("img", { name: "ChatGPT", exact: true })).toBeVisible();
    if (provider.name === "osu!") await screenshot(page, "account-menu.png");

    const signOut = page.getByRole("button", { name: `${provider.name}からサインアウト` });
    const dialog = page.getByRole("dialog", { name: `${provider.name}からサインアウトしますか？` });
    await signOut.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "キャンセル" })).toBeFocused();
    expect(requests).toEqual([]);
    if (provider.name === "osu!") await screenshot(page, "confirm-sign-out.png");
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).toBeHidden();
    await expect(signOut).toBeFocused();
    expect(requests).toEqual([]);

    await signOut.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(requests).toEqual([]);

    await signOut.click();
    await dialog.getByRole("button", { name: "サインアウト", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(provider.account, { exact: true })).toBeHidden();
    expect(requests).toEqual([provider.signOut]);
  });
}
