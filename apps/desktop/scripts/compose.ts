export function isContainerEngine(engine: string | undefined): engine is "docker" | "podman" {
  return engine === "docker" || engine === "podman";
}
