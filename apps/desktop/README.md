# びっくりバンの設定

`apps/desktop/.env.local.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、Polygon の JPYC コントラクトと WalletConnect の Project ID を設定する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には WalletConnect 対応ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。

## Anvil で送金を検証する

[Foundry](https://getfoundry.sh/) の Anvil、Forge、Cast を使う（v1.10.1 で確認）。
実資金、WalletConnect、`.env.local` は不要。
以下のコマンドはリポジトリのルートから実行する。

1. ターミナルを開き、ローカル専用の Anvil を起動する。

   ```bash
   anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --allow-origin http://127.0.0.1:5174
   ```

2. 別のターミナルで、起動後最初の取引として模擬 JPYC をデプロイする。
   先頭のテスト口座に 10,000 模擬 JPYC が発行される。

   ```bash
   forge create apps/desktop/dev/MockJPYC.sol:MockJPYC \
     --root . --out target/forge --cache-path target/cache \
     --rpc-url http://127.0.0.1:8545 --unlocked \
     --from 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266 --broadcast
   ```

   `Deployed to` が `0x5FbDB2315678afecb367f032d93F642f64180aa3` であることを確認する。
   異なる場合は Anvil を停止して手順 1 からやり直す。

3. 開発アプリを起動する。

   ```bash
   VITE_TIP_NETWORK=anvil vp run dev
   ```

   画面に「Anvil（開発用）」と表示されたら「テスト口座に接続」→「びっくりバン」の順に押す。
   先頭口座から 2 番目の口座に、承認画面なしで送金される。
   金額は `VITE_TIP_AMOUNT_JPYC` で変更でき、未設定時は 10 になる。

4. 送金成功の表示とトランザクションハッシュを確認し、別のターミナルで受取残高を確認する。

   ```bash
   cast call --rpc-url http://127.0.0.1:8545 \
     0x5FbDB2315678afecb367f032d93F642f64180aa3 'balanceOf(address)(uint256)' \
     0x70997970c51812dc3a010c7d01b50e0d17dc79c8
   ```

   初回に 10 送ると、最小単位で `10000000000000000000`（小数 18 桁）になる。
   残高不足を試すには、手順 3 で `VITE_TIP_AMOUNT_JPYC=10001` も指定して起動する。

Anvil を停止すると取引と残高は消える。
通常の `vp run dev` と本番ビルドでは Polygon と WalletConnect を使う。
