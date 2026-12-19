import { expect, test, vi } from "vite-plus/test";
import { createArticleLink, createDesktopLink, parseArticleLink } from "./articleLinks";

vi.mock("./platform", () => ({ isWeb: true }));

test("Web 共有とアプリ起動で同じ記事とリレーを開く", () => {
  vi.stubGlobal("location", { origin: "https://blog.example.org" });
  try {
    const address = `30023:${"a".repeat(64)}:特集 / 1?#`;
    const relay = "wss://relay.example.org/test?a=1&b=2";
    const url = new URL(createArticleLink(address, relay));
    expect(url.origin).toBe(location.origin);
    expect(url.pathname).toBe("/articles/" + encodeURIComponent(address));
    expect([...url.searchParams]).toEqual([["relay", relay]]);
    expect(parseArticleLink(createDesktopLink(address, relay))).toEqual({ address, relay });
  } finally {
    vi.unstubAllGlobals();
  }
});
