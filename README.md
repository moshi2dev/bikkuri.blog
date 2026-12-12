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

ブラウザーの E2E テストは `vp exec playwright install chromium` の後に `vp run test:e2e` で実行します。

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

## 記事の生成と選曲

ChatGPT にログインし、プラン利用を許可します。
テーマとモデルを選ぶと Web を検索して記事を生成し、SSE で記事のブロックを表示します。
確認した出典は記事の末尾に表示します。
記事の完成後、記事生成とは別の処理で osu! API を検索し、記事に合う曲を選びます。
記事の生成と選曲には、ChatGPT と osu! のログインが必要です。
pp が主題の場合は、計算値で候補を絞ります。
画面下部の固定プレーヤーは、選んだ譜面の `.osz` に同梱された音源と、ブラウザーで再生可能な背景動画を再生します。
曲名とアーティスト名は osu! の Unicode 表記を優先します。
同じ曲の譜面から Kiai、ブックマーク、休憩をまとめ、再生中に各区間へ移動できます。
1 曲目は最初の Kiai からフェードインします。
Kiai がない場合は曲の先頭からフェードインし、2 曲目以降は先頭から通常の音量で再生します。
「生成中止」を押すと、生成と選曲へのリクエストを中断し、すでに表示した記事のブロックは残します。
この再生機能は個人のローカル環境専用です。
認証、生成、選曲のいずれかに失敗した場合は代替の記事や音源を表示しません。

## tailnet でのプレビュー

端末に保存した ChatGPT 認証情報は tailnet に公開しません。
両方の OAuth が tailnet のブラウザーで完了する構成は未設定です。
