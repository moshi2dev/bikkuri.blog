import { loadEnv, type Plugin } from "vite-plus";
import { registerLocalApi } from "../auth/local-api";
import { readOsuConfig } from "../osu/oauth";
import { apiPath, createSoundtrackRoutes } from "./routes";

export function soundtrackLocalApi(): Plugin {
  let routes: ReturnType<typeof createSoundtrackRoutes>;

  return {
    name: "bikkuri-generative-soundtrack",
    configResolved({ envDir, mode }) {
      const env = loadEnv(mode, envDir, ["OSU_", "BIKKURI_"]);
      routes = createSoundtrackRoutes(readOsuConfig(env), Boolean(env.BIKKURI_TAILNET_ORIGIN));
    },
    configureServer: (server) => registerLocalApi(server, apiPath, routes),
    configurePreviewServer: (server) => registerLocalApi(server, apiPath, routes),
  };
}
