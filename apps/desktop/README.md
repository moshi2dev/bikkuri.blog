# びっくりバンの設定

`apps/desktop/.env.example` を `apps/desktop/.env.local` にコピーし、送金先、金額、Polygon の JPYC コントラクトを設定する。
設定はフロントエンドのビルド時に取り込まれ、アプリ内に公開されるため、秘密情報を設定しない。
送金には EIP-6963 対応のブラウザー拡張ウォレットと、Polygon 上の JPYC および手数料用の POL が必要。
