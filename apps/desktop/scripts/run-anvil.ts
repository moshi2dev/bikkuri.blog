import { spawnSync } from "node:child_process";
import { selectEngine } from "./compose.ts";

const engine = selectEngine(
  process.env.CONTAINER_ENGINE,
  (name) => spawnSync(name, ["compose", "ps"], { stdio: "ignore" }).status === 0,
);
console.info(`${engine} compose で Anvil を起動します。`);
const result = spawnSync(
  engine,
  ["compose", "run", "--rm", "-T", "--service-ports", "--name", "bikkuri-anvil", "anvil"],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
