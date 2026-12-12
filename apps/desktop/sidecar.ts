import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createChatgptRequestHandler } from "./server/chatgpt/plugin.ts";

const server = createServer((request, response) => {
  const address = server.address() as AddressInfo;
  const handleChatgptRequest = createChatgptRequestHandler(address.port);
  void handleChatgptRequest(request, response)
    .then((handled) => {
      if (handled) return;
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
    })
    .catch(() => {
      if (!response.headersSent) {
        response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      }
      response.end("The local ChatGPT service failed.");
    });
});

// API は同じ端末のデスクトップ画面からだけ使えるよう loopback に限定する。
server.listen(0, "127.0.0.1", () => {
  const address = server.address() as AddressInfo;
  process.stdout.write(`${address.port}\n`);
});
