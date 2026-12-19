# bikkuri.blog

> [!NOTE]
> コードフリーズ時点でのコミットハッシュ:
> [50879e934e414d1c81f68d1bdb9972fb9aba3f13](https://github.com/moshi2dev/bikkuri.blog/commit/50879e934e414d1c81f68d1bdb9972fb9aba3f13)

Nostr で記事を配信し、JPYC で投げ銭を受け取れるブログシステムです。
デスクトップアプリは Tauri と Vue で構成しています。
部内向けの [Web 版の開発と公開手順](apps/web/README.md) もあります。

## インストール

[GitHub Releases](https://github.com/moshi2dev/bikkuri.blog/releases) からインストーラーを取得できます。
パッケージマネージャーでもインストールできます。

### macOS（Apple Silicon）

```bash
brew install moshi2dev/tap/bikkuri-blog
```

アプリは署名していません。
起動できない場合は `xattr -dr com.apple.quarantine /Applications/bikkuri.blog.app` を実行します。

### Windows

```powershell
scoop bucket add bikkuri https://github.com/moshi2dev/scoop-bucket
scoop install bikkuri/bikkuri-blog
```

### Arch Linux

`/etc/pacman.conf` に次の設定を追加します。
パッケージには署名していません。

```ini
[bikkuri]
SigLevel = Optional TrustAll
Server = https://github.com/moshi2dev/bikkuri.blog/releases/latest/download
```

```bash
sudo pacman -Sy bikkuri-blog
```

---

## 解説

### 思想

- Nostr を使った分散型のブログシステム
- JPYC を使った投げ銭

AI 生成記事が世の中にははびこっていますが、要するにそういう記事が好きな人が多いとのことかとお思います。我々は、そういう需要があると考え、プロンプトだけ入れたら記事本文とレイアウトを生成する仕組みを作りました。

記事は Nostr リレーに投稿され、読者はアプリで記事を開くと、プロンプトを使って本文とレイアウトが生成されます。

また、記事には投げ銭ボタンがあり、読者は JPYC を送金できます。JPYC は最近流行っている仮想通貨です。

### 構成図

著者は記事のタイトルと生成用のプロンプトを Nostr リレーに投稿します。
読者が記事を開くと、アプリはそのプロンプトを使って本文とレイアウトを生成します。

```mermaid
flowchart LR
    subgraph clients["共通の Vue 画面"]
        desktop["デスクトップ版<br/>Tauri"]
        web["Web 版<br/>ブラウザ"]
    end

    desktop -->|記事生成| openai["OpenAI API"]
    clients --> wallet["ウォレット"] -->|JPYC 送金| contract["びっくりバン<br/>Polygon"]
    desktop <-->|投稿・取得| relay["Nostr リレー<br/>Go"]
    web <-->|投稿・取得| relay
    relay ---|保存| db[("Badger")]
    web --> api["Web 版 API<br/>Cloudflare Workers"]
    api -->|ログイン| keycloak["411 部内認証<br/>Keycloak"]
    api -->|記事生成| sakura["さくらの AI Engine"]
    api --->|音楽連携| auth["osu! 認証 Worker"]
    desktop -->|音楽連携| auth
```

### 記事生成

プロンプトをもとに、AI は HTML と CSS を生成します。いわゆる「Generative UI」です。AIをバックエンドで呼び出して、HTMLを生成し、本物のブログサイトのような見た目を流動的に生成します。記事のプロンプトに応じて、その本人に合った見た目、内容の記事が動的に生成されます。

### なぜネイティブアプリにしたのか

- Sign in with ChatGPT で記事を生成するための機能を無料で使用するためにはローカルホストが必要なため、Web 版では実現できない
- Nostr のリレーに投稿するためには、秘密鍵を安全に管理する必要がある
  - Web 版ではブラウザのローカルストレージに保存することになるが、ネイティブアプリでは OS のキーチェーンや Windows Credential Manager に保存できる

### Web 版

- Sign in with ChatGPT は、OpenAI の課金プランを契約しているものでないと使えない
- ハッカソンに参加している 411 部員の多くは、OpenAI の課金プランを契約していないため、GPT を使った記事生成を体験することができない
  - そのため、主催が用意したさくらの AI のトークンを使って記事生成を体験できるようにした

### どこまで作ったか

全部

---

## 開発

### 前提条件

- [mise](https://mise.jdx.dev/getting-started.html)
- [OS ごとの Tauri のビルド環境](https://v2.tauri.app/start/prerequisites/)
  - Windows
  - macOS
  - Ubuntu / WSL

### セットアップ

```bash
mise i
vp install
```

### 開発サーバーの起動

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

「アカウント」→「設定」で「テスト口座に接続」を押します。
記事ページで金額を選び、「びっくりバン」を押します。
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

### タスクのキャッシュ

`vp run desktop#build` と `vp run utils#build` は、入力が同じときにキャッシュから生成物を復元します。
デスクトップ版では `apps/desktop/dist`、リリース用の実行ファイル、`apps/desktop/src-tauri/target/release/bundle` を復元します。
`utils` では `packages/utils/dist` を復元します。
開発サーバーや監視の起動、Anvil の起動・停止、macOS へのインストールは毎回実行します。

キャッシュの判定だけを確認するには `--dry-run`、今回だけ再ビルドするには `--no-cache` をタスク名の前に指定します。

```bash
vp run --dry-run -v desktop#build
vp run --no-cache desktop#build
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
