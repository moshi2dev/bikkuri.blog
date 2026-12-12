export interface OsuProfile {
  id: number;
  username: string;
}

export function isOsuProfile(value: unknown): value is OsuProfile {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    "username" in value &&
    typeof value.username === "string" &&
    value.username.length > 0
  );
}
