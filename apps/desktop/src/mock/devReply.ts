const blocks = [
  `<header class="hero">
    <div class="river"></div>
    <p class="eyebrow">川辺の観察ノート</p>
    <h1>雨が上がったら、<br>川へ。</h1>
    <p>橋のたもとから、水面と草地をゆっくり眺める30分。</p>
  </header>`,
  `<section>
    <h2>足を止める三つの場所</h2>
    <ol class="stops">
      <li><strong>橋のたもと</strong><p>水面に映る雲の切れ間を探します。</p></li>
      <li><strong>草地の縁</strong><p>草の先についた雨粒を観察します。</p></li>
      <li><strong>帰り道</strong><p>歩き始めたときとの空の色の違いを記録します。</p></li>
    </ol>
  </section>`,
  `<figure class="route">
    <svg viewBox="0 0 640 180" role="img" aria-label="橋、草地、帰り道を結ぶ散歩コース">
      <rect x="0" y="0" width="640" height="180" rx="18" fill="#d5e6da"/>
      <path d="M0 105 C145 48 256 150 392 87 S548 44 640 60" fill="none" stroke="#72a595" stroke-width="36"/>
      <path d="M80 122 Q250 62 310 112 T558 82" fill="none" stroke="#183a32" stroke-width="4"/>
      <circle cx="80" cy="122" r="9" fill="#183a32"/>
      <circle cx="310" cy="112" r="9" fill="#183a32"/>
      <circle cx="558" cy="82" r="9" fill="#183a32"/>
    </svg>
    <figcaption>橋から草地を経て、空の色を見ながらもとの道に戻ります。</figcaption>
  </figure>`,
  `<section><p>水辺を歩く前に、[川の防災情報](https://www.river.go.jp/)で近くの水位を確認してください。</p></section>`,
  `<aside><strong>足元に注意。</strong> 増水した川や濡れた斜面には近づかないでください。</aside>`,
];

const css = `:root{color:#183a32;background:#eaf1e8}
article{padding:clamp(.9rem,4vw,2rem);max-width:52rem;margin:auto}
.hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(1.25rem,5vw,2.75rem);border-radius:1.25rem;background:#143d36;color:#fffbe9}
.river{position:absolute;z-index:-1;inset:0 0 0 38%;opacity:.72;background:repeating-radial-gradient(ellipse at 70% 120%,#c3dfbb 0 1px,transparent 2px 14px),linear-gradient(135deg,transparent,#628c7e)}
.eyebrow{margin:0;letter-spacing:.18em;font-size:.8rem}
h1{font-family:serif;font-size:clamp(2rem,7vw,4rem);margin:.4em 0;line-height:1.12}
h2{margin:1.2em 0 .55em;font-family:serif}
.stops{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.65rem;list-style:none;padding:0;counter-reset:stop}
.stops li{counter-increment:stop;padding:.9rem;border-radius:.8rem;background:#fafbf3;border:1px solid #cadac7}
.stops li::before{content:counter(stop,decimal-leading-zero);display:block;color:#376b59;font:600 .85rem system-ui;margin-bottom:.4rem}
.stops p{margin:.3em 0 0;line-height:1.5}
.route{margin:1.4rem 0}
.route svg{display:block;width:100%}
figcaption{font-size:.9rem;margin-top:.45rem}
a{color:#205c49;text-underline-offset:.2em}
aside{border-inline-start:3px solid #76927b;padding:.45rem .8rem;margin-top:1.25rem}`;

export async function devReply(article: boolean, onDelta: (delta: string) => void) {
  const chunks = article
    ? [JSON.stringify({ css }), ...blocks.map((html) => JSON.stringify({ html }))].map(
        (line) => `${line}\n`,
      )
    : [
        "**橋のたもと**では、水面に映る雲の切れ間を探してみてください。\n\n出発前に[川の防災情報](https://www.river.go.jp/)で水位を確認しましょう。",
      ];
  for (const chunk of chunks) {
    await new Promise((resolve) => setTimeout(resolve, 440));
    onDelta(chunk);
  }
  return { text: chunks.join("") };
}
