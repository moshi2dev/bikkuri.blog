# Vite+ Monorepo Starter

A starter for creating a Vite+ monorepo.

## Development

- Check everything is ready:

```bash
vp run ready
```

- Run the tests:

```bash
vp run -r test
```

- Build the monorepo:

```bash
vp run -r build
```

- Run the development server:

```bash
vp run dev
```

## osu! ログイン

osu! の OAuth アプリに `http://localhost:5174/api/auth/osu/callback` を登録します。
`apps/web/.env.example` を `apps/web/.env.local` にコピーして Client ID と Client Secret を設定します。
`vp -C apps/web dev --port 5174` で起動し、`http://localhost:5174/` を開きます。
osu! の認可コードは PKCE と使い捨ての `state` で検証し、ユーザー情報の取得後は osu! のトークンを保存しません。
ブラウザーの `HttpOnly` Cookie と、端末内の SQLite に保存したセッション ID のハッシュで、再起動後も最長 30 日間ログインを維持します。

## 記事の選曲デモ

ChatGPT にログインしてプラン利用を許可してから、osu! にログインします。
同じ画面でモデルとテーマを選ぶと、ChatGPT が生成した記事を SSE で受け取り、Vue が完成したブロックから表示します。
完成後、記事に関連する候補を osu! API で検索し、ChatGPT が選んだ複数の実在譜面をプレイリストに並べます。
pp が主題の場合は、計算値で候補を絞ります。
画面下部の固定プレーヤーは、選んだ譜面の `.osz` に同梱された音源と、ブラウザーで再生可能な背景動画を再生します。
曲名とアーティスト名は osu! の Unicode 表記を優先します。
難易度ごとの試聴開始位置、ブックマーク、Kiai、休憩を保存し、曲の途中へ移動する操作に使います。
「生成中止」を押すと、生成と選曲へのリクエストを中断し、すでに表示した記事のブロックは残します。
この再生機能は個人のローカル環境専用です。
認証、生成、選曲のいずれかに失敗した場合は代替の記事や音源を表示しません。

## tailnet でのプレビュー

端末に保存した ChatGPT 認証情報は tailnet に公開しません。
両方の OAuth が tailnet のブラウザーで完了する構成は未設定です。
