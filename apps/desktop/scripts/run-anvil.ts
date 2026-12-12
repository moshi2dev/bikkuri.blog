import { spawnSync } from "node:child_process";
import { isContainerEngine } from "./compose.ts";

const engine = process.env.CONTAINER_ENGINE;
if (!isContainerEngine(engine)) {
  console.error("CONTAINER_ENGINE に docker または podman を指定してください。");
  process.exit(1);
}
console.info(`${engine} compose で Anvil を起動します。`);
const result = spawnSync(
  engine,
  ["compose", "run", "--rm", "-T", "--service-ports", "--name", "bikkuri-anvil", "anvil"],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
