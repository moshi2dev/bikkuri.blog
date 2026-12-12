import { isAvatarUrl } from "../../shared/auth/avatar";
import { fetchOsuToken, type OsuConfig } from "./oauth";

export async function getOsuAvatar(config: OsuConfig, userId: number, request: typeof fetch) {
  const token = await fetchOsuToken(
    config,
    { grant_type: "client_credentials", scope: "public" },
    request,
  );
  const response = await request(`https://osu.ppy.sh/api/v2/users/${userId}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("osu! avatar request failed");
  const profile: unknown = await response.json();
  if (
    typeof profile !== "object" ||
    profile === null ||
    !("id" in profile) ||
    profile.id !== userId
  ) {
    throw new Error("Invalid osu! avatar profile");
  }
  return "avatar_url" in profile && isAvatarUrl(profile.avatar_url) ? profile.avatar_url : null;
}
