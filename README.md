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

## リレーのローカル起動

Gleam と Erlang/OTP をインストールしてから、リポジトリのルートで実行します。

```bash
cd apps/relay
gleam run
```

WebSocket クライアントで `ws://127.0.0.1:8080/` に接続できます。
現在は接続を受け付け、受信したメッセージを読み捨てます。
