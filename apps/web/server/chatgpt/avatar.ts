import { isAvatarUrl } from "../../src/auth/avatar";
import type { Credential } from "./credentials";
import { issuer } from "./token";

export async function getChatGptAvatar(credential: Credential) {
  const response = await fetch(`${issuer}/api/accounts/oauth/userinfo`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${credential.accessToken}` },
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("ChatGPT avatar request failed");
  const profile: unknown = await response.json();
  if (
    typeof profile !== "object" ||
    profile === null ||
    !("sub" in profile) ||
    profile.sub !== credential.subject
  )
    throw new Error("Invalid ChatGPT avatar profile");
  return "picture" in profile && isAvatarUrl(profile.picture) ? profile.picture : null;
}
