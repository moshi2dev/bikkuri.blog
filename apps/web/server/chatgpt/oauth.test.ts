import { createServer } from "node:http";
import { once } from "node:events";
import { expect, test, vi } from "vite-plus/test";
import { createAuthorizationUrl, handleCallback } from "./oauth";

vi.mock("@bikkuri/chatgpt/credentials", () => ({
  readRegistration: async () => null,
  getHostId: async () => "urn:uuid:test",
}));

test("拒否された認可でもstateを使い切り、開始したブラウザーのオリジンに戻す", async ({
  onTestFinished,
}) => {
  const server = createServer((request, response) => {
    void handleCallback(request, response, port);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error();
  const port = address.port;
  const origin = `localhost:${port}`;
  const authorization = new URL(await createAuthorizationUrl(port, origin));
  const callback = new URL(authorization.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("state", authorization.searchParams.get("state") ?? "");
  callback.searchParams.set("error", "access_denied");
  const first = await fetch(callback, { redirect: "manual" });
  expect(first.status).toBe(303);
  expect(first.headers.get("location")).toBe(`http://${origin}/?chatgpt=permission_not_granted`);
  const replay = await fetch(callback, { redirect: "manual" });
  expect(replay.headers.get("location")).toBe("/?chatgpt=expired_sign_in");
});
