import { invoke, isTauri } from "@tauri-apps/api/core";
import { shallowRef } from "vue";

type Profile = { id: number; username: string };
type Session = { profile: Profile | null };
export const osuProfile = shallowRef<Profile | null>(null);

export const osu = {
  available: isTauri(),
  async getSession() {
    const session = await invoke<Session>("get_osu_session");
    osuProfile.value = session.profile;
    return session;
  },
  async signIn() {
    const profile = await invoke<Profile>("begin_osu_sign_in");
    osuProfile.value = profile;
    return profile;
  },
  cancelSignIn: () => invoke<void>("cancel_osu_sign_in"),
  async signOut() {
    await invoke<void>("sign_out_osu");
    osuProfile.value = null;
  },
};
