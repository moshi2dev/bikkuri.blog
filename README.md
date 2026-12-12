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

mise を有効にしたシェルで、リポジトリのルートから次のコマンドを実行します。
`mise i` は `mise.toml` に指定した Gleam、Erlang/OTP、rebar3 をインストールします。

```bash
mise i
cd apps/relay
gleam run
```

WebSocket クライアントで `ws://127.0.0.1:8080/` に接続できます。
現在は接続を受け付け、受信したメッセージを読み捨てます。
