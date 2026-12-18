import { LongFormArticle } from "nostr-tools/kinds";
import { finalizeEvent, generateSecretKey } from "nostr-tools/pure";
import { Relay } from "nostr-tools/relay";

const examples = [
  {
    id: "riverside-after-rain",
    title: "雨が上がったら、川へ。",
    prompt: `雨上がりの川辺を30分歩くための、日本語の観察ブログを作ってください。
読者は近所を歩く大人です。実在の場所や調査結果を捏造せず、静かで具体的な文章にしてください。
濃い青緑の見出し面に生成りの文字を使い、右側にCSSの細い同心線で水面を描いてください。
「川辺の観察ノート」「雨が上がったら、川へ。」に続けて、橋のたもと・草地の縁・帰り道の3つを番号付きカードにしてください。
各カードにはその場で観察する対象を1つずつ書き、末尾には増水した川と滑りやすい足元への短い注意を置いてください。
本文の背景は淡いセージ色、見出しは明朝系、本文は読みやすいゴシック系に。狭い画面ではカードを1列にしてください。`,
  },
  {
    id: "first-reading-circle",
    title: "短編一つではじめる読書会",
    prompt: `初参加の人が多い、60分の短編読書会を開くための日本語ブログを作ってください。
町の小さな書店の紙の案内をイメージし、きなりの背景、墨色の文字、えんじの差し色を使ってください。
紙面のように細い罫線と余白を使い、冒頭にタイトルと目的、中央に当日の時間配分、末尾に進行役が使える質問を3つ載せてください。
時間配分には開始時の自己紹介、印象に残った一節の共有、感想の対話、締めくくりを含め、合計を60分に合わせてください。
作品名は例として断定せず、発言を強制しない進め方を書いてください。スマートフォンでは時刻・項目を縦に並べ、横スクロールさせないでください。`,
  },
  {
    id: "spring-dinner",
    title: "春野菜の夕食を30分で",
    prompt: `春キャベツ、卵、じゃがいもで二人分の夕食を作る、日本語の料理ブログにしてください。
昼の台所を思わせる白地とレモン色を中心に、青い小見出しとCSSの格子模様を控えめに使ってください。
冒頭に30分で作る主菜と副菜を並べ、材料の分量、並行して進められる調理手順、食材を置き換える場合の案を1つ載せてください。
手順は5分刻みの順番が分かるようにし、卵は十分に加熱する案にしてください。
広い画面では材料と手順を2列、狭い画面では材料から順に1列で見せてください。写真は使わず、CSSの色面と罫線で構成してください。`,
  },
];

const relay = await Relay.connect("ws://127.0.0.1:8080/", { timeout: 5000 });
const key = generateSecretKey();
const now = Math.floor(Date.now() / 1000);
try {
  for (const [index, { id, title, prompt }] of examples.entries()) {
    await relay.publish(
      finalizeEvent(
        {
          kind: LongFormArticle,
          created_at: now - index,
          tags: [
            ["d", id],
            ["title", title],
          ],
          content: prompt,
        },
        key,
      ),
    );
    console.log(title);
  }
} finally {
  relay.close();
}
