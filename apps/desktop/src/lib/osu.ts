import { invoke, isTauri } from "@tauri-apps/api/core";
import { shallowRef } from "vue";
import { isWeb } from "./platform";
import { webRequest } from "./webRequest";

type Profile = { id: number; username: string };
type Session = { profile: Profile | null };
export const osuProfile = shallowRef<Profile | null>(null);

export const osu = {
  available: isWeb || isTauri(),
  async getSession() {
    const session: Session = isWeb
      ? await (await webRequest("/api/osu/session")).json()
      : await invoke<Session>("get_osu_session");
    osuProfile.value = session.profile;
    return session;
  },
  async signIn() {
    if (isWeb) {
      const response = await webRequest("/api/osu/login", {});
      const { url } = (await response.json()) as { url: string };
      location.assign(url);
      return;
    }
    const profile = await invoke<Profile>("begin_osu_sign_in");
    osuProfile.value = profile;
    return profile;
  },
  cancelSignIn: () => (isWeb ? Promise.resolve() : invoke<void>("cancel_osu_sign_in")),
  async signOut() {
    if (isWeb) await webRequest("/api/osu/logout", {});
    else await invoke<void>("sign_out_osu");
    osuProfile.value = null;
  },
};
