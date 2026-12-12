# びっくりバンの設定

`apps/desktop/.env.local.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、Polygon の JPYC コントラクトと WalletConnect の Project ID を設定する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には WalletConnect 対応ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。

## Anvil で送金を検証する

Docker Compose または Podman Compose が使える環境で、コンテナエンジンを起動する。
リポジトリのルートから以下のコマンドを実行する。
Foundry と Solidity コンパイラはコンテナ内で動作する。
実資金、WalletConnect、`.env.local` は不要。

1. Anvil を起動して模擬 JPYC を自動デプロイする。

   ```bash
   vp run desktop#anvil
   ```

   `docker compose ps`、`podman compose ps` の順で接続を確認し、最初に成功した方を使う。
   明示的に選ぶ場合は `CONTAINER_ENGINE=podman vp run desktop#anvil` のように `docker` または `podman` を指定する。

   タスクは `apps/desktop/compose.yaml` で指定した公式 Foundry イメージを使用し、RPC を `127.0.0.1:8545` に公開する。
   「Anvil と模擬 JPYC の準備ができました。」と表示されたら、ターミナルはそのままにする。
   先頭のテスト口座には 10,000 模擬 JPYC が発行される。

2. 別のターミナルで開発アプリを起動する。

   ```bash
   VITE_TIP_NETWORK=anvil vp run dev
   ```

   画面に「Anvil（開発用）」と表示されたら「テスト口座に接続」→「びっくりバン」の順に押す。
   先頭口座から 2 番目の口座に、承認画面なしで送金される。
   金額は `VITE_TIP_AMOUNT_JPYC` で変更でき、未設定時は 10 になる。

3. 送金成功の表示とトランザクションハッシュを確認し、別のターミナルで受取残高を確認する。

   ```bash
   docker exec bikkuri-anvil cast call --rpc-url http://127.0.0.1:8545 \
     0x5FbDB2315678afecb367f032d93F642f64180aa3 'balanceOf(address)(uint256)' \
     0x70997970c51812dc3a010c7d01b50e0d17dc79c8
   ```

   手順 1 で Podman を使った場合は、先頭の `docker` を `podman` に置き換える。
   初回に 10 送ると、最小単位で `10000000000000000000`（小数 18 桁）になる。
   残高不足を試すには、手順 2 で `VITE_TIP_AMOUNT_JPYC=10001` も指定して起動する。

手順 1 のターミナルで `Ctrl+C` を押すとコンテナが削除され、取引と残高は消える。
通常の `vp run dev` と本番ビルドでは Polygon と WalletConnect を使う。
