import { ERROR_CODES, isErrorCode } from "./errors";

export async function webRequest(path: string, body?: unknown) {
  const response = await fetch(path, {
    redirect: "error",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (response.ok) return response;
  if (response.status === 401) {
    const returnTo = location.pathname + location.search;
    location.replace("/login?" + new URLSearchParams({ returnTo }));
    throw new Error(ERROR_CODES.RESPONSE_SESSION_EXPIRED);
  }
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (data?.error && isErrorCode(data.error)) throw new Error(data.error);
  throw new Error(ERROR_CODES.REQUEST_FAILED);
}
