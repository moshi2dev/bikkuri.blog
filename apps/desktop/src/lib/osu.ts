import { invoke, isTauri } from "@tauri-apps/api/core";
import { shallowRef } from "vue";

type Profile = { id: number; username: string };
type Session = { available: boolean; profile: Profile | null };
type Config = { client_id: string; client_secret: string };
export type OsuPreview = { id: number; title: string; artist: string; audioUrl: string };
export const osuProfile = shallowRef<Profile | null>(null);

export const osu = {
  available: isTauri(),
  async getSession() {
    const session = await invoke<Session>("get_osu_session");
    osuProfile.value = session.profile;
    return session;
  },
  async signIn(config?: Config) {
    const profile = await invoke<Profile>("begin_osu_sign_in", { config });
    osuProfile.value = profile;
    return profile;
  },
  async signOut() {
    await invoke<void>("sign_out_osu");
    osuProfile.value = null;
  },
  previews: (query: string) => invoke<OsuPreview[]>("search_osu_previews", { query }),
};
