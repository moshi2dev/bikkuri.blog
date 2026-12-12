const track = (id: number, title: string, isrc: string, mood: string) => ({
  id,
  title,
  artist: "Kevin MacLeod",
  source: `https://incompetech.com/music/royalty-free/index.html?isrc=${isrc}`,
  mood,
});

export const catalog = [
  track(6848, "Rocket", "USUAN1100568", "driving, intense, dark electronica"),
  track(64083, "Oh, Christmas Tree", "USUAN1100366", "bright, playful piano and guitar"),
  track(2523137, "Bittersweet", "USUAN1700004", "quiet, reflective"),
];

export const licenseUrl = "https://creativecommons.org/licenses/by/4.0/";
