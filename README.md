# bikkuri.blog

Nostr で記事を配信し、JPYC で投げ銭を受け取れるブログシステムです。デスクトップアプリは Tauri と Vue で構成しています。

## 開発

開発モードで起動します。

```bash
vp run dev
```

アプリをビルドします。

```bash
vp run desktop#build
```

macOS アプリをビルドして `/Applications` に配置します。

```bash
vp run desktop#install:macos
```

コードの確認とテストには `vp check` と `vp test` を使います。Rust のテストとチェックは `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` と `cargo check --locked --release --manifest-path apps/desktop/src-tauri/Cargo.toml` を実行します。

## リレーのローカル起動

mise を有効にしたシェルで、リポジトリのルートから次のコマンドを実行します。
`mise i` は `mise.toml` に指定した Go をインストールします。

```bash
mise i
cd apps/relay
go run .
```

Nostr クライアントで `ws://127.0.0.1:8080/` に接続できます。

リレーは待ち受けの開始・終了とエラーを標準出力に記録します。
通常はテキスト形式で、`APP_ENV=production go run .` で起動すると JSON 形式になります。
Badger のログは標準エラー出力に記録されます。

投稿・購読の方法や保存先については [リレーの README](apps/relay/README.md) を参照してください。
