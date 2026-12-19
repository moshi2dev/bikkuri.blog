import {
  BookOpen,
  Building2,
  CodeXml,
  Compass,
  FlaskConical,
  Globe,
  HeartPulse,
  Leaf,
  Music2,
  Palette,
  Rocket,
  Users,
  Utensils,
} from "@lucide/vue";
import { h, render } from "vue";

export const articleOgpIcons = {
  book: BookOpen,
  city: Building2,
  code: CodeXml,
  compass: Compass,
  science: FlaskConical,
  globe: Globe,
  health: HeartPulse,
  leaf: Leaf,
  music: Music2,
  art: Palette,
  rocket: Rocket,
  people: Users,
  food: Utensils,
};

export async function loadArticleOgpIcon(name: keyof typeof articleOgpIcons, color: string) {
  const root = document.createElement("div");
  render(h(articleOgpIcons[name], { size: 192, color, strokeWidth: 1.6 }), root);
  const svg = root.querySelector("svg");
  if (!svg) return;
  const url = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  render(null, root);
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
