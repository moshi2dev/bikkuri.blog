export async function authorizationUrl(response: Response, origin: string) {
  const data: unknown = await response.json();
  if (
    typeof data !== "object" ||
    data === null ||
    !("authorizationUrl" in data) ||
    typeof data.authorizationUrl !== "string"
  )
    throw new Error();
  const url = new URL(data.authorizationUrl);
  if (url.origin !== origin || url.username || url.password) throw new Error();
  return url.href;
}
