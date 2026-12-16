import { invoke, isTauri } from "@tauri-apps/api/core";

type Profile = { id: number; username: string };
type Session = { available: boolean; profile: Profile | null };
type Config = { client_id: string; client_secret: string };

export const osu = {
  available: isTauri(),
  getSession: () => invoke<Session>("get_osu_session"),
  signIn: (config?: Config) => invoke<Profile>("begin_osu_sign_in", { config }),
  signOut: () => invoke<void>("sign_out_osu"),
};
