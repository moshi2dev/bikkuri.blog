export interface DemoArticle {
  id: string;
  title: string;
  paragraphs: string[];
}

export const demoArticles: [DemoArticle, ...DemoArticle[]] = [
  {
    id: "pp",
    title: "osu!で最初の130ppを目指す",
    paragraphs: [
      "osu!standardで130ppに届く譜面を探している。まずはMODなしで、最後まで精度を落とさずに叩ける曲を選びたい。",
      "高いppを狙うとつい難しい譜面ばかり選ぶけれど、今日は叩き慣れたテンポでフルコンボを目指す。",
    ],
  },
  {
    id: "rain",
    title: "雨上がりの散歩",
    paragraphs: [
      "雨がやんだ夕方、川沿いを歩いた。水たまりに街灯が映り、遠くで電車が橋を渡る音がした。",
    ],
  },
  {
    id: "race",
    title: "最後の直線",
    paragraphs: [
      "残り百メートル。隣のレーンの足音が近づいてきた。腕を振るたび、スタンドの声が大きくなる。",
    ],
  },
];

export function performanceTopic(article: DemoArticle) {
  const text = [article.title, ...article.paragraphs].join("\n");
  if (!/(?:^|[^a-z])pp(?![a-z])|performance points?/i.test(text.normalize("NFKC"))) return null;
  const target = text.normalize("NFKC").match(/(\d{1,4})\s*pp(?![a-z])/i);
  return { target: target ? Number(target[1]) : null };
}
