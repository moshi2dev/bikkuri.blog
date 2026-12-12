import { loadEnv, type Plugin, type ViteDevServer } from "vite-plus";
import { authPath, readOsuConfig } from "./oauth";
import { createOsuRoutes } from "./routes";

export function osuLocalApi(): Plugin {
  let routes: ReturnType<typeof createOsuRoutes>;

  function register(middlewares: ViteDevServer["middlewares"]) {
    middlewares.use((request, response, next) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (!url.pathname.startsWith(`${authPath}/`)) return next();

      void routes(request.method, url, request.headers)
        .then(async (result) => {
          const body = await result.text();
          result.headers.forEach((value, key) => {
            if (key !== "set-cookie") response.setHeader(key, value);
          });
          const cookies = result.headers.getSetCookie();
          if (cookies.length) response.setHeader("Set-Cookie", cookies);
          response.writeHead(result.status);
          response.end(body);
        })
        .catch(next);
    });
  }

  return {
    name: "bikkuri-osu-local-api",
    configResolved({ envDir, mode }) {
      routes = createOsuRoutes(readOsuConfig(loadEnv(mode, envDir, "OSU_")));
    },
    configureServer: ({ middlewares }) => register(middlewares),
    configurePreviewServer: ({ middlewares }) => register(middlewares),
  };
}
