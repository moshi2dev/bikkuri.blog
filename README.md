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
起動と停止には既定で Docker を使います。
Podman を使う場合は、事前に PowerShell では `$env:CONTAINER_ENGINE = "podman"`、Bash では `export CONTAINER_ENGINE=podman` を実行してください。

Windows の PowerShell では、Docker Desktop を Linux コンテナモードで起動してから実行します。

```powershell
vp run desktop#anvil:up
$env:VITE_TIP_NETWORK = "anvil"
try { vp run dev } finally { Remove-Item Env:VITE_TIP_NETWORK }
```

Bash では次のように実行します。

```bash
vp run desktop#anvil:up
VITE_TIP_NETWORK=anvil vp run dev
```

画面に「Anvil（開発用）」と表示されたら、「テスト口座に接続」→「びっくりバン」の順に押します。
残高の確認方法や接続できないときの対処は、[デスクトップ版の README](apps/desktop/README.md#anvil-で送金を検証する) を参照してください。

アプリを終了したら、次のコマンドで Anvil を停止します。
コンテナを削除すると、テスト用の取引と残高は消えます。

```bash
vp run desktop#anvil:down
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

## リレーのローカル起動

mise を有効にしたシェルで、リポジトリのルートから次のコマンドを実行します。
`mise i` は `mise.toml` に指定した Go をインストールします。

```bash
mise i
cd apps/relay
go run ./cmd/relay
```

Nostr クライアントで `ws://127.0.0.1:8080/` に接続できます。

リレーは待ち受けの開始・終了とエラーを標準出力に記録します。
通常はテキスト形式で、`APP_ENV=production go run ./cmd/relay` で起動すると JSON 形式になります。
Badger のログは標準エラー出力に記録されます。

投稿・購読の方法や保存先については [リレーの README](apps/relay/README.md) を参照してください。

## Web 版の記事生成と選曲

Web 版は Tauri デスクトップアプリとは別に起動します。
osu! の OAuth アプリに `http://localhost:5174/api/auth/osu/callback` を登録し、`apps/web/.env.example` を `apps/web/.env.local` にコピーして Client ID と Client Secret を設定します。
次のコマンドで起動し、`http://localhost:5174/` を開きます。

```bash
vp -C apps/web dev --port 5174
```

ChatGPT にログインしてプラン利用を許可し、osu! にログインすると記事を生成できます。
記事の生成後に osu! API から譜面を検索し、選んだ曲の音源と背景動画を再生します。
この Web 版の生成と再生は、個人のローカル環境での利用を想定しています。
