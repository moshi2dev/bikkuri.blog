# bikkuri.blog

Nostr で記事を配信し、JPYC で投げ銭を受け取れるブログシステムです。デスクトップアプリは Tauri と Vue で構成しています。

## 開発

開発モードで起動します。

```bash
vp run dev
```

実資金を使わずにびっくりバンを試すには、[Anvil で送金を検証する](apps/desktop/README.md#anvil-で送金を検証する) を参照してください。

アプリをビルドします。

```bash
vp run desktop#build
```

macOS アプリをビルドして `/Applications` に配置します。

```bash
vp run desktop#install:macos
```

コードの確認とテストには `vp check` と `vp test` を使います。Rust のテストとチェックは `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` と `cargo check --locked --release --manifest-path apps/desktop/src-tauri/Cargo.toml` を実行します。
