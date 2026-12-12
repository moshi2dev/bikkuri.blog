export function resolveContainerEngine(engine = "docker") {
  return engine === "docker" || engine === "podman" ? engine : undefined;
}
