import { expect, test } from "vite-plus/test";
import { relayUrl } from "./relaySettings";

test("デフォルトの接続 relay は relay.moshi2.dev である", () => {
  expect(relayUrl.value).toBe("wss://relay.moshi2.dev/");
});
