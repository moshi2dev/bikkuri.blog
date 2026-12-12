import { expect, test } from "vite-plus/test";
import { resolveContainerEngine } from "./compose";

test("defaults to Docker when CONTAINER_ENGINE is unset", () => {
  expect(resolveContainerEngine(undefined)).toBe("docker");
});

test.each(["docker", "podman"])("uses the explicitly selected engine %s", (engine) => {
  expect(resolveContainerEngine(engine)).toBe(engine);
});

test.each(["", "unknown"])("rejects an invalid engine (%s)", (engine) => {
  expect(resolveContainerEngine(engine)).toBeUndefined();
});
