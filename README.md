# bikkuri.blog

Nostr で記事を配信し、JPYC で投げ銭を受け取れるブログシステムです。デスクトップアプリは Tauri と Vue で構成しています。

## 開発

### 初回セットアップ

[mise](https://mise.jdx.dev/getting-started.html) をインストールし、シェルで有効にします。
デスクトップアプリをビルドするには、[Tauri の前提条件](https://v2.tauri.app/start/prerequisites/) に従って、開発する OS のビルド環境も用意します。
これらのシステムパッケージは `mise i` や `vp install` ではインストールされません。

- Windows では Visual Studio Build Tools の「C++ によるデスクトップ開発」をインストールし、WebView2 ランタイムがあることを確認します。
- macOS では `xcode-select --install` で Xcode Command Line Tools をインストールします。
- Ubuntu では以下を実行します。
  WSL 上で Linux 版をビルドする場合も、Ubuntu のターミナルで実行します。

```bash
sudo apt update
sudo apt install build-essential pkg-config cmake curl wget file \
  libwebkit2gtk-4.1-dev libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev
```

Ubuntu で「linker `cc` not found」と表示されたら、上記の `build-essential` がインストールされているか確認します。

次に、リポジトリのルートで `mise.toml` の内容を確認してから、開発ツールと依存関係をインストールします。

```bash
mise trust
mise i
vp install
```

### 開発モードで起動

リポジトリのルートで次のコマンドを実行します。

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
