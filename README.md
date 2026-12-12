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
セッションは再起動後も最長 30 日間有効です。
