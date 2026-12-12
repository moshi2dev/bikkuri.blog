const engines = ["docker", "podman"];

export function selectEngine(
  preferred: string | undefined,
  available: (engine: string) => boolean,
) {
  if (preferred && !engines.includes(preferred)) {
    throw new Error("CONTAINER_ENGINE には docker または podman を指定してください。");
  }
  const candidates = preferred ? [preferred] : engines;
  const engine = candidates.find((name) => available(name));
  if (!engine) {
    const commands = candidates.map((name) => `${name} compose ps`).join(" または ");
    throw new Error(`Compose に接続できません。apps/desktop で ${commands} を確認してください。`);
  }
  return engine;
}
