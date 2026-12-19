# フロント単体での開発

リポジトリ直下で `vp -C apps/desktop dev --port 5174 --bypass-lock` を実行し、ブラウザで http://localhost:5174/ を開く。

# 記事一覧の確認

リポジトリ直下で `vp run dev` を実行する。
ChatGPT にサインインしてホーム画面を開く。
アプリ起動時の接続先は `wss://relay.moshi2.dev/` で、長文記事（kind 30023）を更新日時の新しい順に最大 10 件取得する。
「設定」の Nostr 欄で「変更先のリレー URL」に `ws://` または `wss://` で始まる URL を入力して「接続先を更新」を押すと、接続に成功したリレーを記事一覧と投稿に使う。
接続先を切り替えると前の一覧が消えるので、「一覧を更新」を押して記事を取得する。
URL の編集中も「一覧を更新」は現在の接続先から取得し、入力中の URL は変更しない。
入力中の URL が現在の接続先と異なる間は投稿できない。
外部のリレーに投稿すると、記事と著者の公開鍵が第三者に公開される場合がある。

[ローカルリレー](../../README.md#リレーのローカル起動) を使う場合は、起動後に「変更先のリレー URL」に `ws://127.0.0.1:8080/` を入力して「接続先を更新」を押す。
ビルド済みアプリからローカルリレーに接続する場合は、リレーの起動時に [`RELAY_ORIGIN_PATTERNS`](../relay/README.md#起動時の設定) に `localhost:*,127.0.0.1:*,localhost,tauri.localhost` を指定する。

## 生成記事を API なしで確認する

ローカルリレーの起動後に、リポジトリ直下で `vp run desktop#nostr:seed` を実行すると、表示の指示を含むサンプルプロンプトを 3 件投稿する。
`VITE_MOCK_STREAM=true` を設定してフロントを起動し、ローカルリレーに切り替えて「一覧を更新」を押す。
「雨が上がったら、川へ。」を開く。
初回は記事生成モデルを選ぶと、固定の HTML と CSS が章ごとに追加される。
以降は記事を開くと保存済みのモデルで生成を始める。

# びっくりバンの設定

`apps/desktop/.env` には Polygon 本番と Amoy の公開コントラクトアドレスとデプロイブロック番号を保存し、Git で共有する。
本番は `VITE_JPYC_CONTRACT_ADDRESS` と `VITE_BIKKURI_BANG_ADDRESS`、Amoy は `VITE_AMOY_JPYC_ADDRESS` と `VITE_AMOY_BIKKURI_BANG_ADDRESS` を使う。
`.env.local` の同名の変数は空欄でも優先されるため、共有の値を使う場合は重複する行を削除する。

`apps/desktop/.env.local.example` を `apps/desktop/.env.local` にコピーし、ネットワークと WalletConnect の Project ID を設定する。
Polygon 本番では `VITE_TIP_NETWORK=polygon` を指定する。
未指定でも本番に接続する。
未知の値を指定した場合はエラーを表示し、送金を停止する。
`contracts/BikkuriBang.sol` のデプロイ時に JPYC のアドレスをコンストラクタに渡し、デプロイした契約のアドレスを `VITE_BIKKURI_BANG_ADDRESS` に設定する。
履歴の探索はデプロイ時のブロック（本番は `VITE_BIKKURI_BANG_DEPLOY_BLOCK`、Amoy は `VITE_AMOY_BIKKURI_BANG_DEPLOY_BLOCK`）から始める。
送金前に `token()` が返すアドレスと `VITE_JPYC_CONTRACT_ADDRESS` を照合する。
照合だけでは契約の実装を確認できないため、利用枠を承認する前にデプロイ先とコードを確認する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
履歴の照会には既定の RPC を使う。
過去の状態を取得できない場合は、必要なログが揃うまで 100 ブロックずつ遡るため、古い送金の照会に時間がかかる。
`.env.local` の `VITE_TIP_HISTORY_RPC_URL` に対象ネットワークのアーカイブ RPC の URL を指定すると、履歴の照会だけに使える。
URL はアプリに組み込まれるため、秘密の API キーは含めない。
Anvil ではこの指定を無視する。
送金には WalletConnect 対応ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。

「記事を書く」で「びっくりバンの送金先」に JPYC を受け取るウォレットのアドレスを入力する。
入力したアドレスは記事とともに Nostr の `jpyc-recipient` タグで公開される。
投稿に成功した送金先はこの端末に保存され、次回から「履歴から選ぶ」で最近使った順に選択できる。
空欄で投稿しても履歴は残る。
空欄で投稿した記事や、送金先タグがない過去の記事、不正な値や複数の送金先タグがある記事には送金できない。
記事の識別子を表す `d` タグがない場合も、閲覧はできるが送金と集計はできない。
従来の `VITE_TIP_RECIPIENT_ADDRESS` は使用しない。

「アカウント」→「設定」でウォレットを接続する。
記事ページの「著者の公開鍵」を開くと、公開鍵とびっくりバンの送金先を確認できる。
記事ページ上部の「びっくりバン」を開き、青 10・黄色 30・オレンジ 50・紫 100 JPYC から金額を選ぶ。
「びっくりバン」を押すと、選んだ金額が送金待ちに追加され、回数と合計金額が表示される。
送金が確定するとトーストで金額と回数が表示され、「取引ハッシュ」を開くとハッシュを確認できる。
最後に押してから 1 秒後に、同じ色の分をまとめ、色ごとに順番にウォレットへ依頼する。
利用枠が足りない場合、必要に応じて既存の枠をゼロに戻し、合計額だけを承認してから送金する。
ウォレットが一括実行に対応済み（`atomic.status = supported`）なら承認と送金をまとめて依頼し、それ以外は順番に依頼する。
承認後に中断すると利用枠が残ることがある。
送金中に押した分も、同じ色ごとにまとめる。
前の送金結果が確定し、最後に押してから 1 秒以上経過すると、次の依頼を送る。
送金後は 2 秒間隔で確定ブロックを再確認する。
10 回待っても未確定なら反映待ちの案内を表示し、パネルを開いている間は 10 秒間隔で再確認する。
同じパネルに、確定したびっくりバンが合計 10 個以下なら、個数分のアイコンを色ごとに並べる。
合計 11 個以上なら、色ごとにアイコン 1 個と数字で個数を表示する。
表示中の記事の送金先と一致し、4 色のいずれかの単価で送られた分だけを集計する。

拒否や失敗が確定した分は再送せず、待機中の分だけを次に依頼する。
送金結果が不明な場合や、ウォレットを切断したとき、画面を離れたときは、待機中の分を破棄する。

## 送金コントラクト

`tip` は呼び出し元から指定された受取人に JPYC を直接移す。
アプリは `tipWithCount` に、送金先、JPYC の最小単位で表した単価、回数、送金者の nostr 公開鍵、記事の集計キーを渡す。
集計キーは `30023:<著者公開鍵>:<d タグの値>` を UTF-8 で符号化したバイト列の Keccak-256 ハッシュで、既存の ABI の `articleEventId` に渡す。
編集でイベント ID が変わっても同じ記事に集計する。
旧方式のイベント ID で送金した分は含めない。
コントラクトは単価 × 回数分を送金し、`TipBatchRecorded` に単価と回数を記録して、集計キーごとの個数を加算する。
送金者の鍵は記事投稿と共通で、未作成なら初回の送金準備時に OS の資格情報ストアへ保存する。
公開鍵と集計キーは自己申告で、コントラクトは署名や著者と受取人の対応を検証しない。
両方の値はウォレットアドレスや金額とともに公開される。
送金成功は JPYC の `Transfer`、送金コントラクトの `Tipped` と `TipBatchRecorded` を依頼時の値と照合して確認する。
Polygon と Amoy では `finalized` ブロックまでの成功した取引について、この 3 種類のログを照合する。
取引ハッシュと `TipBatchRecorded` のログ番号が同じものは 1 回だけ数える。
履歴を取得できなかった場合は、未検証の `tipCount` を表示せず、取得失敗を知らせる。

リポジトリのルートで順に Solidity のテスト、ABI の再生成、生成済み ABI との照合を実行できる。

```bash
docker compose -f apps/desktop/compose.yaml run --rm --entrypoint forge anvil test --root . --contracts contracts
vpx apps/desktop/scripts/bikkuri-abi.ts
vpx apps/desktop/scripts/bikkuri-abi.ts --check
```

## Polygon 本番にデプロイする

共有済みの契約を使う場合はデプロイ不要。
コマンドの引数がデプロイ先を決めるため、アプリの `VITE_TIP_NETWORK` が `amoy` でも次のコマンドは本番を対象にする。
手数料には実際の POL が必要で、実行するたびに新しい契約が作成される。

1. Docker を起動し、ブラウザのウォレットを Polygon 本番（チェーン ID `137`）に切り替える。
2. リポジトリのルートで次のコマンドを実行する。

   ```bash
   vp run desktop#deploy polygon
   ```

3. ローカルページで「ウォレットを接続」を押し、口座と [JPYC の公式アドレス](https://github.com/jpycoin) を確認する。
   コマンドは共有 `.env` の `VITE_JPYC_CONTRACT_ADDRESS` の形式と Polygon 上のコードの存在を確認する。
   別のトークンでもこの確認は通るため、実行者が公式情報と照合する。
   作成した契約の通貨は変更できない。
4. 「Polygon 本番にデプロイ」を押し、ウォレットでネットワークと手数料を確認して契約作成を 1 件承認する。
   本番では既存の JPYC を使い、`BikkuriBang` だけを作成する。
5. 取引と `token()` の照合後、`git diff -- apps/desktop/.env` で `VITE_BIKKURI_BANG_ADDRESS` と `VITE_BIKKURI_BANG_DEPLOY_BLOCK` だけが更新されたことを確認する。
   コミットと push は自動では行わない。

結果が不明な場合は、再実行前にターミナルのリンクから [PolygonScan](https://polygonscan.com/) で取引を確認する。

## Polygon Amoy で送金を検証する

開発時も配布ビルドも `apps/desktop/.env.local` に `VITE_TIP_NETWORK=amoy` を指定する。
単価と WalletConnect の Project ID は本番と共用する。

### Amoy にデプロイする

共有済みの契約を使う場合はこの手順を省略する。
Amoy では既存のテスト用 JPYC を使い、コマンドを実行するたびに `BikkuriBang` を 1 件作成する。

1. Docker を起動し、ブラウザの MetaMask などで [Polygon Amoy](https://docs.polygon.technology/pos/reference/rpc-endpoints)（チェーン ID `80002`、RPC `https://polygon-amoy.drpc.org`）に切り替える。
   送金テストに使う口座に手数料用のテスト POL を用意する。
2. リポジトリのルートで次のコマンドを実行する。

   ```bash
   vp run desktop#deploy amoy
   ```

3. Foundry でのコンパイル後に開くローカルページで「ウォレットを接続」を押す。
   自動で開かない場合はターミナルの URL を拡張機能のあるブラウザで開く。
4. 接続口座を確認し、画面に表示された `VITE_AMOY_JPYC_ADDRESS` の値を Amoy の公式テスト用 JPYC アドレスと照合する。
   コマンドが自動で確認するのはアドレスの形式とコードの存在まで。
   「Amoy にデプロイ」を押し、ウォレットで契約作成を 1 件承認する。
5. 取引と `token()` の照合後に `.env` の `VITE_AMOY_BIKKURI_BANG_ADDRESS` と `VITE_AMOY_BIKKURI_BANG_DEPLOY_BLOCK` だけが更新される。
   コミットと push は自動では行わない。
   共有時は `git diff -- apps/desktop/.env` で公開アドレスとデプロイブロック番号だけが含まれることを確認する。

途中で拒否した場合や結果を確認できない場合は自動再送せず、ファイルも更新しない。
送信済みの取引は取り消されないので、再実行前にターミナルのリンクから取引履歴を確認する。

### アプリから送金する

受取人が送金元と異なることを確認し、リポジトリのルートで `vp run dev` を実行する。
設定を変えた場合は開発アプリを再起動し、配布する場合は再ビルドする。
「アカウント」→「設定」で、テスト用 JPYC を持つ口座を WalletConnect で接続する。
記事ページに戻って金額を選び、「びっくりバン」を押す。
ウォレットでネットワーク・金額・アドレスを確認して承認する。
「取引ハッシュ」を開いて [Amoy PolygonScan](https://amoy.polygonscan.com/) で検索し、同じ取引にテスト用 JPYC の `Transfer` と送金コントラクトの `Tipped` があることを確認する。

## Anvil で送金を検証する

以下のコマンドはリポジトリのルートから実行する。
起動と停止には既定で Docker を使う。
Windows では Docker Desktop を Linux コンテナモードで起動しておく。
Podman を使う場合は、事前に PowerShell では `$env:CONTAINER_ENGINE = "podman"`、Bash では `export CONTAINER_ENGINE=podman` を実行し、残高とログの確認では `docker compose` を `podman compose` に置き換える。
Foundry と Solidity コンパイラはコンテナ内で動作する。
実資金、WalletConnect、`.env.local` は不要。

1. Anvil をバックグラウンドで起動する。
   模擬 JPYC と送金コントラクトが順に自動でデプロイされ、先頭のテスト口座に 10,000 模擬 JPYC が発行される。

   ```bash
   vp run desktop#anvil:up
   ```

2. 同じターミナルで開発アプリを起動する。

   PowerShell ではアプリ終了時に Anvil の指定を解除する。

   ```powershell
   $env:VITE_TIP_NETWORK = "anvil"
   try { vp run dev } finally { Remove-Item Env:VITE_TIP_NETWORK }
   ```

   Bash では次のように実行する。

   ```bash
   VITE_TIP_NETWORK=anvil vp run dev
   ```

   接続先をローカルリレーに切り替え、送金先を 2 番目のテスト口座 `0x70997970c51812dc3a010c7d01b50e0d17dc79c8` にした記事を投稿する。
   「アカウント」→「設定」で「テスト口座に接続」を押す。
   記事ページで青（10 JPYC）を選んで「びっくりバン」を押す。
   先頭口座から 2 番目の口座に、承認画面なしで送金される。

3. 送金成功の表示とトランザクションハッシュを確認し、アプリを終了してから受取残高を確認する。

   ```bash
   docker compose -f apps/desktop/compose.yaml exec anvil cast call --rpc-url http://127.0.0.1:8545 0x5FbDB2315678afecb367f032d93F642f64180aa3 'balanceOf(address)(uint256)' 0x70997970c51812dc3a010c7d01b50e0d17dc79c8
   ```

   初回に 10 送ると、最小単位で `10000000000000000000`（小数 18 桁）になる。

4. 検証後にコンテナを停止・削除する。
   取引と残高は消える。

   ```bash
   vp run desktop#anvil:down
   ```

接続できない場合は `docker compose -f apps/desktop/compose.yaml logs anvil` で「Anvil と模擬 JPYC の準備ができました。」と表示されているか確認する。
以前から使っている作業ディレクトリで `anvil.sh: 2: set: Illegal option` が出る場合は、`apps/desktop/scripts/anvil.sh` の改行コードをエディターで LF に変更して保存し、手順 1 を再実行する。
`VITE_TIP_NETWORK=anvil` は開発時のみ有効で、配布ビルドでは Polygon 本番に接続する。

# Nostr の記事投稿を確認する

各端末はリポジトリのルートから開始する。
Go 1.27.5、Rust（stable）、Node.js 24 以降、Vite+（`vp`）が使えれば `mise` は不要。
リレーと自動テストだけなら Go と Rust、Tauri のビルド環境を用意し、手順 1 から「自動テスト」に進む。

## アプリから投稿する

開発用の Tauri アプリと同梱リレーを使う。
投稿にウォレットは不要。
初回の投稿または送金準備時に、OS の資格情報ストア（サービス `bikkuri.blog`、アカウント `nostr`）に秘密鍵を作成する。
鍵を削除すると次の投稿から著者が変わる。

1. 端末 A で `cd apps/relay && go run ./cmd/relay` を実行し、待ち受け開始のログを確認する。
   同梱リレーがすでに `127.0.0.1:8080` で起動中なら、そのまま使う。
2. 端末 B で `vp install` を実行してから `vp run dev` を実行する。
   ChatGPT にサインインしてホーム画面を開く。
   「設定」で「変更先のリレー URL」に `ws://127.0.0.1:8080/` を入力して「接続先を更新」を押す。
   「記事を書く」でタイトルを「投稿テスト」、本文を「確認用の本文」にする。
   タイトルまたはプロンプトが空白だけの場合や、送金先が不正な場合は投稿できないことを確認する。
   送金先は空欄のままでも投稿できる。
3. 投稿先が `ws://127.0.0.1:8080/` であることを確認し、「記事を投稿」を押す。
   投稿完了画面にタイトルと共有リンクが表示されることを確認する。
4. 端末 C で下の「投稿した記事を取得する」のコマンドを実行する。
   `kind` が 30023、`tags` の `title` と `content` が入力どおりであることを確認する。
5. アプリを終了し、手順 2〜4 を繰り返す。
   今度は送金先を指定し、`jpyc-recipient` タグの値が入力どおりであることを確認する。
   2 件の `pubkey` が同じで、`d` タグとイベント ID がそれぞれ異なることを確認する。
6. 端末 A で Ctrl+C を押し、リレーの停止後に投稿する。
   エラーが表示され、タイトルと本文が残ることを確認する。
   同じ端末で `go run ./cmd/relay` を実行し、再投稿できることを確認する。

## 投稿した記事を取得する

以下のコマンドはアプリで選択した接続先にかかわらず、ローカルリレー（`ws://127.0.0.1:8080/`）の最新の長文記事を最大 10 件表示する。

```bash
vp run desktop#nostr:articles
```

投稿した 1 件だけを照合するには、`EVENT_ID` を上のコマンドで表示された 64 桁のイベント ID に置き換える。

```bash
vp run desktop#nostr:articles -- EVENT_ID
```

## 自動テスト

端末 A のリレーを起動したまま、別の端末で次のコマンドを実行する。
別のポートで検証する場合は、テスト実行時に環境変数 `TEST_RELAY_PORT` でポート番号を指定する。
アプリを起動せずに Rust の `nostr-sdk` で「投稿テスト」を投稿し、別接続から同じ記事を取得する。
`round_trip_article ... ok` と `1 passed` が表示されれば成功。
既定のポートを使った場合は、上の `vp run desktop#nostr:articles` でも確認できる。

```bash
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml round_trip_article -- --ignored
```

リレーを起動した状態で次のコマンドを実行すると、テスト記事の投稿・再取得と、OS に一時保存したテスト鍵の再読み込みを検証できる。
テスト鍵は検証後に削除され、記事はリレーに残る。

```bash
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml article::tests -- --include-ignored
```

# GitHub Releases での配布

`desktop-v1.2.3` のように `desktop-v` と 3 つの数値をドットで区切ったバージョンからなるタグを push すると、[Release desktop](../../.github/workflows/desktop-release.yml) が起動する。
タグのバージョンをアプリに設定し、次のファイルがすべてそろうと GitHub Release を自動公開する。

| OS              | CPU           | 配布形式                    |
| --------------- | ------------- | --------------------------- |
| macOS           | Apple Silicon | DMG                         |
| Windows         | x64           | NSIS インストーラー（.exe） |
| Debian / Ubuntu | x64           | .deb                        |

ビルドには [本番の osu! 認証サーバー](../auth/README.md) を使う。
びっくりバンを利用するには、タグを push する前に GitHub の Settings → Secrets and variables → Actions → Variables でリポジトリ変数 `VITE_WALLETCONNECT_PROJECT_ID` を設定する。
この値は配布ファイルに含まれる。

macOS の Developer ID 署名と公証、Windows のコード署名は行わないため、インストール時や起動時に OS が警告を表示することがある。
