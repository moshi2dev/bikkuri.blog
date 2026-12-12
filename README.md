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
`/soundtrack` にテーマを入力すると、ChatGPT が記事のブロックを生成し、Vue が描画します。
ChatGPT が記事の表示後に osu! API で確認した許諾済みの譜面から自動で選曲し、その `.osz` に同梱されたフル音源の再生を開始します。
pp が主題の記事では、目標 pp に対応する計算値で候補を絞ってから ChatGPT に渡します。
認証、生成、選曲のいずれかに失敗した場合は代替の記事や音源を表示しません。

## tailnet でのプレビュー

端末に保存した ChatGPT 認証情報は tailnet に公開しません。
両方の OAuth が tailnet のブラウザーで完了する構成は未設定です。
