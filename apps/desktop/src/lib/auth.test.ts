import { afterEach, expect, test, vi } from "vite-plus/test";
import { auth } from "./auth";
import { webRequest } from "./webRequest";

vi.mock("./platform", () => ({ isWeb: true }));

afterEach(() => vi.unstubAllGlobals());

test("未ログインとセッション取得失敗を区別する", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", request);
  expect(await auth.getSession()).toEqual({ connected: false, email: null, canRunPrompts: false });
  await expect(auth.getSession()).rejects.toThrow();
});

test("API の認証が切れたら記事とリレーをログイン後の復帰先にする", async () => {
  const url = new URL("https://blog.example/articles/example?relay=wss%3A%2F%2Fexample.org");
  const replace = vi.fn();
  const assign = vi.fn();
  vi.stubGlobal("location", Object.assign(url, { replace, assign }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
  const target = url.pathname + url.search;
  await expect(webRequest("/api/models")).rejects.toThrow("RESPONSE_SESSION_EXPIRED");
  url.href = new URL(replace.mock.calls[0][0], url).href;
  expect(url.pathname).toBe("/login");
  await auth.signIn();
  const login = new URL(assign.mock.calls[0][0], url);
  expect(login.pathname).toBe("/auth/login");
  expect(login.searchParams.get("returnTo")).toBe(target);
});

test("ログアウトで Worker の Cookie とページ内の状態を破棄する", async () => {
  const replace = vi.fn();
  const request = vi.fn().mockResolvedValue(Response.json({ connected: false }));
  vi.stubGlobal("location", { replace });
  vi.stubGlobal("fetch", request);
  await auth.signOut();
  expect(request).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
  expect(replace).toHaveBeenCalledWith("/login");
});
