import type { OgpCard } from "./articleOgp";

const themes = {
  ink: ["#1a2330", "#86adc8"],
  forest: ["#142e27", "#a1d59e"],
  ocean: ["#103657", "#80d4e7"],
  plum: ["#331a44", "#ebaddf"],
  earth: ["#44291f", "#ffbd85"],
} as const;

export function renderArticleOgp({ headline, theme }: OgpCard) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) return;
  const [background, accent] = themes[theme];
  context.fillStyle = background;
  context.fillRect(0, 0, 1200, 630);
  context.strokeStyle = accent;
  context.globalAlpha = 0.28;
  context.lineWidth = 3;
  for (const radius of [156, 216, 276]) {
    context.beginPath();
    context.arc(1060, 115, radius, 0, 2 * Math.PI);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.fillStyle = accent;
  context.fillRect(80, 176, 84, 8);
  context.font = "700 68px system-ui, sans-serif";
  context.fillStyle = "#fff";
  context.textBaseline = "top";
  let line = "";
  let y = 225;
  for (const character of headline) {
    if (context.measureText(line + character).width > 1040) {
      context.fillText(line, 80, y);
      line = "";
      y += 90;
    }
    line += character;
  }
  context.fillText(line, 80, y);
  return canvas.toDataURL();
}
