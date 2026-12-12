import { expect, test } from "vite-plus/test";
import { isContainerEngine } from "./compose";

test.each(["docker", "podman"])("uses the explicitly selected engine %s", (engine) => {
  expect(isContainerEngine(engine)).toBe(true);
});

test.each([undefined, "", "unknown"])("rejects a missing or invalid engine (%s)", (engine) => {
  expect(isContainerEngine(engine)).toBe(false);
});
