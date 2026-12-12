import blossom from "./assets/openai-blossom.svg";
import osu from "./assets/osu.png";

export const providers = {
  chatgpt: { name: "ChatGPT", logo: blossom, avatarEndpoint: "/api/chatgpt/avatar" },
  osu: { name: "osu!", logo: osu, avatarEndpoint: "/api/auth/osu/avatar" },
};

export type Provider = keyof typeof providers;
