export type WebEnv = {
  Bindings: {
    APP_ORIGIN: string;
    KEYCLOAK_ISSUER: string;
    KEYCLOAK_CLIENT_ID: string;
    KEYCLOAK_CLIENT_SECRET: string;
    SESSION_SECRET: string;
    OSU_CLIENT_ID: string;
    OSU_CLIENT_SECRET: string;
    SAKURA_TOKEN: string;
    AI_GATEWAY_ID: string;
    AI: {
      websearch(input: {
        gatewayId: string;
        query: string;
        provider: string;
        limit: number;
      }): Promise<Response>;
    };
    ASSETS: { fetch(request: Request): Promise<Response> };
  };
  Variables: { user: { sub: string; email: string | null } };
};
