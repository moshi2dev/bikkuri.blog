# びっくりバンの設定

`apps/desktop/.env.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、Polygon の JPYC コントラクトと WalletConnect の Project ID を設定する。
Project ID は [Reown Dashboard](https://dashboard.reown.com/) で取得する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には WalletConnect 対応ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。
