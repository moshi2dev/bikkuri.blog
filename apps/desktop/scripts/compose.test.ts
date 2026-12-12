import { expect, test, vi } from "vite-plus/test";
import { selectEngine } from "./compose";

test("prefers Docker and falls back to Podman when Docker is unavailable", () => {
  expect(selectEngine(undefined, () => true)).toBe("docker");
  expect(selectEngine(undefined, (name) => name === "podman")).toBe("podman");
  expect(() => selectEngine(undefined, () => false)).toThrow(
    "docker compose ps または podman compose ps",
  );
});

test("uses only the requested engine", () => {
  const available = vi.fn(() => true);
  expect(selectEngine("podman", available)).toBe("podman");
  expect(available).toHaveBeenCalledExactlyOnceWith("podman");
  expect(() => selectEngine("docker", (name) => name === "podman")).toThrow("docker compose ps");
  expect(() => selectEngine("unknown", available)).toThrow("CONTAINER_ENGINE");
});
