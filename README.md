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

同じサーバーの `/soundtrack` で記事を切り替えます。
pp の記事では、osu!standard の MOD なしで目標 pp に届く譜面を、許諾済みの候補から選びます。
音源は選んだ譜面の `.osz` に同梱されているファイルを再生します。
それ以外の記事の選曲には ChatGPT のログインとプラン利用の許可が必要です。
