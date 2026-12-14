# びっくりバンの設定

`apps/desktop/.env.local.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、Polygon の JPYC コントラクトと WalletConnect の Project ID を設定する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には WalletConnect 対応ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。

## Anvil で送金を検証する

以下のコマンドはリポジトリのルートから実行する。
起動と停止には既定で Docker を使う。
Windows では Docker Desktop を Linux コンテナモードで起動しておく。
Podman を使う場合は、事前に PowerShell では `$env:CONTAINER_ENGINE = "podman"`、Bash では `export CONTAINER_ENGINE=podman` を実行し、残高とログの確認では `docker compose` を `podman compose` に置き換える。
Foundry と Solidity コンパイラはコンテナ内で動作する。
実資金、WalletConnect、`.env.local` は不要。

1. Anvil をバックグラウンドで起動する。
   模擬 JPYC は自動でデプロイされ、先頭のテスト口座に 10,000 模擬 JPYC が発行される。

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

   画面に「Anvil（開発用）」と表示されたら「テスト口座に接続」→「びっくりバン」の順に押す。
   先頭口座から 2 番目の口座に、承認画面なしで送金される。
   金額は `VITE_TIP_AMOUNT_JPYC` で変更でき、未設定時は 10 になる。

3. 送金成功の表示とトランザクションハッシュを確認し、アプリを終了してから受取残高を確認する。

   ```bash
   docker compose -f apps/desktop/compose.yaml exec anvil cast call --rpc-url http://127.0.0.1:8545 0x5FbDB2315678afecb367f032d93F642f64180aa3 'balanceOf(address)(uint256)' 0x70997970c51812dc3a010c7d01b50e0d17dc79c8
   ```

   初回に 10 送ると、最小単位で `10000000000000000000`（小数 18 桁）になる。
   残高不足を試すには、手順 2 で `VITE_TIP_AMOUNT_JPYC=10001` も指定して起動する。

4. 検証後にコンテナを停止・削除する。
   取引と残高は消える。

   ```bash
   vp run desktop#anvil:down
   ```

接続できない場合は `docker compose -f apps/desktop/compose.yaml logs anvil` で「Anvil と模擬 JPYC の準備ができました。」と表示されているか確認する。
以前から使っている作業ディレクトリで `anvil.sh: 2: set: Illegal option` が出る場合は、`apps/desktop/scripts/anvil.sh` の改行コードをエディターで LF に変更して保存し、手順 1 を再実行する。
通常の `vp run dev` と本番ビルドでは Polygon と WalletConnect を使う。

# Nostr の記事投稿を確認する

リポジトリのルートで `mise i` と `vp install` を実行する。
開発用の Tauri アプリと同梱リレーを使う。
ChatGPT のサインインやウォレットは不要。
初回投稿時に OS の資格情報ストア（サービス `bikkuri.blog`、アカウント `nostr`）に秘密鍵を作成する。
鍵を削除すると次の投稿から著者が変わる。

1. 端末 A で `cd apps/relay && go run .` を実行し、待ち受け開始のログを確認する。
2. 端末 B で `vp run dev` を実行する。
   「記事を書く」でタイトルを「投稿テスト」、本文を「確認用の本文」にする。
   空白だけの欄があると投稿できないことも確認する。
3. 「ローカルリレーに投稿」を押す。
   入力欄が空になり、イベント ID が表示されることを確認する。
4. 端末 C で次のコマンドの `EVENT_ID` を表示された 64 桁の ID に置き換えて実行する（Bash、Node.js 24）。
   `kind` が 30023、`tags` の `title` と `content` が入力どおりであることを確認する。

   ```bash
   node --input-type=module -e '
   const ws = new WebSocket("ws://127.0.0.1:8080/");
   ws.onopen = () => ws.send(JSON.stringify(["REQ", "check", {ids: [process.argv[1]]}]));
   ws.onmessage = ({data}) => {
     const [type, , event] = JSON.parse(data);
     if (type === "EVENT") console.log(event);
     if (type === "EOSE") ws.close();
   };' EVENT_ID
   ```

5. アプリを終了し、手順 2〜4 を繰り返す。
   2 件の `pubkey` が同じで、`d` タグとイベント ID がそれぞれ異なることを確認する。
6. 端末 A で Ctrl+C を押し、リレーの停止後に投稿する。
   エラーが表示され、タイトルと本文が残ることを確認する。
   同じ端末で `go run .` を実行し、再投稿できることを確認する。

リレーを起動した状態で次のコマンドを実行すると、テスト記事の投稿・再取得と、OS に一時保存したテスト鍵の再読み込みを検証できる。
テスト鍵は検証後に削除され、記事はリレーに残る。

```bash
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml article::tests -- --include-ignored
```
