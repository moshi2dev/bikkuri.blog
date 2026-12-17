# フロント単体での開発

リポジトリ直下で `vp -C apps/desktop dev --port 5174 --bypass-lock` を実行し、ブラウザで http://localhost:5174/ を開く。

# 記事一覧の確認

[ローカルリレー](../../README.md#リレーのローカル起動) を起動し、別のターミナルで `vp run dev` を実行する。
ChatGPT にサインインしてホーム画面を開く。
アプリ起動時の接続先は `ws://127.0.0.1:8080/` で、長文記事（kind 30023）を更新日時の新しい順に最大 10 件取得する。
別のリレーから取得するには「リレー URL」に `ws://` または `wss://` で始まる URL を入力して「更新」を押す。
取得に成功すると、アプリを閉じるまでその URL が選択される。

ビルド済みアプリから接続する場合は、リレーの起動時に [`RELAY_ORIGIN_PATTERNS`](../relay/README.md#起動時の設定) に `localhost:*,127.0.0.1:*,localhost,tauri.localhost` を指定する。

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
