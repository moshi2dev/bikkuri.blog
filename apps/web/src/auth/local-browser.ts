export function isLocalBrowser() {
  return ["localhost", "127.0.0.1"].includes(window.location.hostname);
}
