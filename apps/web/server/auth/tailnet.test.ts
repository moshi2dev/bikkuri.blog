import { expect, test } from "vite-plus/test";
import { matchesTailnet, readTailnetOrigin } from "./tailnet";

test("accepts only the configured HTTPS tailnet origin", () => {
  const origin = readTailnetOrigin("https://blog.example.ts.net:8443");
  const headers = {
    host: "blog.example.ts.net:8443",
    origin: "https://blog.example.ts.net:8443",
    "x-forwarded-proto": "https",
  };
  expect(matchesTailnet(headers, "POST", origin)).toBe(true);
  expect(
    matchesTailnet({ ...headers, origin: "https://other.example.ts.net" }, "POST", origin),
  ).toBe(false);
  expect(matchesTailnet({ ...headers, "x-forwarded-proto": "http" }, "POST", origin)).toBe(false);
  expect(readTailnetOrigin("https://example.com")).toBeUndefined();
});
