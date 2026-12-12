import { loadEnv, type Plugin } from "vite-plus";
import { registerLocalApi } from "../auth/local-api";
import { authPath, readOsuConfig } from "./oauth";
import { createOsuRoutes } from "./routes";

export function osuLocalApi(): Plugin {
  let routes: ReturnType<typeof createOsuRoutes>;

  return {
    name: "bikkuri-osu-local-api",
    configResolved({ envDir, mode }) {
      routes = createOsuRoutes(readOsuConfig(loadEnv(mode, envDir, "OSU_")));
    },
    configureServer: (server) => registerLocalApi(server, authPath, routes),
    configurePreviewServer: (server) => registerLocalApi(server, authPath, routes),
  };
}
