import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("./payment.js", import.meta.url), "utf8");
const address = "0x1111111111111111111111111111111111111111";
const token = "0x2222222222222222222222222222222222222222";

function setup(amount, request) {
  const elements = Object.fromEntries(
    [
      "details",
      "wallet",
      "send",
      "status",
      "transaction",
      "qr-dialog",
      "qr-details",
      "open-qr",
      "close-qr",
    ].map((id) => [
      id,
      {
        textContent: "",
        value: "",
        disabled: true,
        handlers: {},
        children: [],
        showModal() {
          this.open = true;
        },
        close() {
          this.open = false;
        },
        addEventListener(type, fn) {
          this.handlers[type] = fn;
        },
        append(child) {
          this.children.push(child);
        },
      },
    ]),
  );
  const handlers = {};
  const window = {
    addEventListener(type, fn) {
      handlers[type] = fn;
    },
    dispatchEvent() {},
  };
  const document = {
    querySelector(selector) {
      return elements[selector.slice(1)];
    },
    createElement() {
      return {};
    },
  };
  runInNewContext(script, {
    URLSearchParams,
    Event,
    window,
    document,
    history: { replaceState() {} },
    location: { hash: `#recipient=${address}&token=${token}&amount=${amount}`, pathname: "/" },
    setTimeout,
    Error,
  });
  handlers["eip6963:announceProvider"]?.({
    detail: { info: { uuid: "wallet", name: "Wallet" }, provider: { request } },
  });
  elements.wallet.value = "wallet";
  elements.wallet.handlers.change?.();
  return elements;
}

test("sends the configured ERC-20 amount on Polygon", async () => {
  const calls = [];
  const request = async (call) => {
    calls.push(call);
    if (call.method === "eth_requestAccounts") return [address];
    if (call.method === "eth_chainId") return "0x89";
    if (call.method === "eth_call") return `0x${(18).toString(16).padStart(64, "0")}`;
    if (call.method === "eth_sendTransaction") return `0x${"a".repeat(64)}`;
    if (call.method === "eth_getTransactionReceipt")
      return {
        status: "0x1",
        logs: [
          {
            address: token,
            topics: [
              "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
              "0x",
              `0x${address.slice(2).padStart(64, "0")}`,
            ],
            data: `0x${(10n * 10n ** 18n).toString(16)}`,
          },
        ],
      };
  };
  const elements = setup("10", request);
  await elements.send.handlers.click();
  const sent = calls.find((call) => call.method === "eth_sendTransaction").params[0];
  assert.equal(sent.to, token);
  assert.equal(
    sent.data,
    `0xa9059cbb${address.slice(2).padStart(64, "0")}${(10n * 10n ** 18n).toString(16).padStart(64, "0")}`,
  );
  assert.equal(elements.status.textContent, "びっくりバンを送金しました。");
});

test("does not send zero or invalid amounts", async () => {
  const calls = [];
  const elements = setup("0", async (call) => {
    calls.push(call);
    if (call.method === "eth_requestAccounts") return [address];
    if (call.method === "eth_chainId") return "0x89";
    if (call.method === "eth_call") return `0x${"12".padStart(64, "0")}`;
  });
  await elements.send.handlers.click();
  assert.equal(
    calls.some((call) => call.method === "eth_sendTransaction"),
    false,
  );
  assert.equal(elements.status.textContent, "金額が不正です。");
});

test("opens and closes the QR payment dialog", () => {
  const elements = setup("10", async () => {});
  elements["open-qr"].handlers.click();
  assert.equal(elements["qr-dialog"].open, true);
  assert.match(elements["qr-details"].textContent, /10 JPYC/);
  elements["close-qr"].handlers.click();
  assert.equal(elements["qr-dialog"].open, false);
});
