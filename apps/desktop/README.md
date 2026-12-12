# びっくりバンの設定

`apps/desktop/.env.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、JPYC コントラクト、WalletConnect の Project ID を設定する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には Polygon 上の JPYC と手数料用の POL が必要。
