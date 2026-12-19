import type { OgpCard } from "./articleOgp";
import { loadArticleOgpIcon } from "./articleOgpIcons";

function foreground(color: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.179 ? "#000" : "#fff";
}

function drawMotif(context: CanvasRenderingContext2D, motif: OgpCard["motif"]) {
  const nodes = [
    [-128, 88],
    [-106, -106],
    [48, -140],
    [135, -40],
    [124, 116],
  ];
  switch (motif) {
    case "orbit":
      for (const radius of [130, 168, 206]) {
        context.beginPath();
        context.ellipse(0, 0, radius, radius * 0.7, -0.55, 0, 2 * Math.PI);
        context.stroke();
      }
      break;
    case "links":
      for (const [x, y] of nodes) {
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(x, y);
        context.stroke();
        context.beginPath();
        context.arc(x, y, 12, 0, 2 * Math.PI);
        context.fill();
      }
      break;
    case "waves":
      for (const y of [-120, -60, 0, 60, 120]) {
        context.beginPath();
        context.moveTo(-170, y);
        context.bezierCurveTo(-60, y - 95, 60, y + 95, 170, y);
        context.stroke();
      }
      break;
    case "tiles":
      for (const x of [-135, -45, 45, 135]) {
        for (const y of [-135, -45, 45, 135]) {
          context.beginPath();
          context.roundRect(x - 34, y - 34, 68, 68, 14);
          context.stroke();
        }
      }
  }
}

export async function renderArticleOgp({
  headline,
  background,
  accent,
  icon,
  motif,
  layout,
}: OgpCard) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) return;
  const graphicX = layout === "left" ? 953 : 247;
  const textX = layout === "left" ? 80 : 445;
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.translate(graphicX, 315);
  context.fillStyle = accent;
  context.strokeStyle = accent;
  context.globalAlpha = 0.42;
  context.lineWidth = 4;
  drawMotif(context, motif);
  context.globalAlpha = 1;
  context.beginPath();
  context.roundRect(-100, -100, 200, 200, 46);
  context.fill();
  const image = await loadArticleOgpIcon(icon, foreground(accent));
  if (image) context.drawImage(image, -64, -64, 128, 128);
  context.restore();

  context.font = "700 64px system-ui, sans-serif";
  context.textBaseline = "top";
  const lines: string[] = [];
  let line = "";
  for (const character of headline) {
    if (context.measureText(line + character).width > 675) {
      lines.push(line);
      line = "";
    }
    line += character;
  }
  lines.push(line);
  const textY = (canvas.height - lines.length * 76) / 2;
  context.fillStyle = accent;
  context.fillRect(textX, textY - 24, 74, 6);
  context.fillStyle = foreground(background);
  for (const [index, text] of lines.entries()) context.fillText(text, textX, textY + index * 76);
  return canvas.toDataURL();
}
