const reply = JSON.stringify({
  html: `<article class="walk">
  <header class="hero">
    <div class="river"></div>
    <p class="eyebrow">川辺の観察ノート</p>
    <h1>雨が上がったら、<br>川へ。</h1>
    <p>橋のたもとから、水面と草地をゆっくり眺める30分。</p>
  </header>
  <section>
    <h2>足を止める三つの場所</h2>
    <ol class="stops">
      <li><strong>橋のたもと</strong><p>水面に映る雲の切れ間を探します。</p></li>
      <li><strong>草地の縁</strong><p>草の先についた雨粒を観察します。</p></li>
      <li><strong>帰り道</strong><p>歩き始めたときとの空の色の違いを記録します。</p></li>
    </ol>
  </section>
  <aside><strong>足元に注意。</strong> 増水した川や濡れた斜面には近づかないでください。</aside>
</article>`,
  css: `:root{color:#183a32;background:#eaf1e8}
.walk{padding:clamp(.9rem,4vw,2rem);max-width:52rem;margin:auto}
.hero{position:relative;isolation:isolate;overflow:hidden;padding:clamp(1.25rem,5vw,2.75rem);border-radius:1.25rem;background:#143d36;color:#fffbe9}
.river{position:absolute;z-index:-1;inset:0 0 0 38%;opacity:.72;background:repeating-radial-gradient(ellipse at 70% 120%,#c3dfbb 0 1px,transparent 2px 14px),linear-gradient(135deg,transparent,#628c7e)}
.eyebrow{margin:0;letter-spacing:.18em;font-size:.8rem}
h1{font-family:serif;font-size:clamp(2rem,7vw,4rem);margin:.4em 0;line-height:1.12}
h2{margin:1.2em 0 .55em;font-family:serif}
.stops{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.65rem;list-style:none;padding:0;counter-reset:stop}
.stops li{counter-increment:stop;padding:.9rem;border-radius:.8rem;background:#fafbf3;border:1px solid #cadac7}
.stops li::before{content:counter(stop,decimal-leading-zero);display:block;color:#376b59;font:600 .85rem system-ui;margin-bottom:.4rem}
.stops p{margin:.3em 0 0;line-height:1.5}
aside{border-inline-start:3px solid #76927b;padding:.45rem .8rem;margin-top:1.25rem}`,
});

export async function* devReply() {
  for (let i = 0; i < reply.length; i += 160) {
    await new Promise((resolve) => setTimeout(resolve, i === 0 ? 250 : 25));
    yield reply.slice(i, i + 160);
  }
}
