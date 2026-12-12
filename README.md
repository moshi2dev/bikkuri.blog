# bikkuri.blog

Nostr で記事を配信し、JPYC で投げ銭を受け取れるブログシステムです。デスクトップアプリは Tauri と Vue で構成しています。

## 開発

開発モードで起動します。

```bash
vp run dev
```

### Anvil でびっくりバンを試す

実資金や WalletConnect を使わず、模擬 JPYC で送金を試せます。
リポジトリのルートで Anvil をバックグラウンド起動し、同じターミナルで開発アプリを起動します。
Podman を使う場合は、起動と停止の `docker compose` を `podman compose` に置き換えてください。

```bash
docker compose -f apps/desktop/compose.yaml up -d
VITE_TIP_NETWORK=anvil vp run dev
```

画面に「Anvil（開発用）」と表示されたら、「テスト口座に接続」→「びっくりバン」の順に押します。
残高の確認方法や接続できないときの対処は、[デスクトップ版の README](apps/desktop/README.md#anvil-で送金を検証する) を参照してください。

アプリを終了したら、次のコマンドで Anvil を停止します。
コンテナを削除すると、テスト用の取引と残高は消えます。

```bash
docker compose -f apps/desktop/compose.yaml down
```

### ビルドとインストール

アプリをビルドします。

```bash
vp run desktop#build
```

macOS アプリをビルドして `/Applications` に配置します。

```bash
vp run desktop#install:macos
```

### チェックとテスト

コードの確認とテストには `vp check` と `vp test` を使います。
Rust のテストとチェックは `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` と `cargo check --locked --release --manifest-path apps/desktop/src-tauri/Cargo.toml` を実行します。
