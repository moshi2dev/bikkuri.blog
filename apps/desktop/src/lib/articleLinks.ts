import { isArticleAddress } from "./articles";
import { parseRelayUrl } from "./nostr";
import { isWeb } from "./platform";

export function createArticleLink(address: string, relay: string) {
  if (!isWeb) return createDesktopLink(address, relay);
  const url = new URL("/articles/" + encodeURIComponent(address), location.origin);
  url.searchParams.set("relay", relay);
  return url.href;
}

export function createDesktopLink(address: string, relay: string) {
  const url = new URL("bikkuri://open/article");
  url.search = new URLSearchParams({ address, relay }).toString();
  return url.href;
}

export function parseArticleLink(link: string) {
  try {
    const url = new URL(link);
    if (url.protocol !== "bikkuri:" || url.host !== "open" || url.pathname !== "/article") return;
    const address = url.searchParams.get("address");
    const relay = url.searchParams.get("relay");
    if (
      !address ||
      !isArticleAddress(address) ||
      !relay ||
      url.username ||
      url.password ||
      url.hash
    )
      return;
    return { address, relay: parseRelayUrl(relay).href };
  } catch {
    return;
  }
}
