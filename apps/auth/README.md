# osu! 認証用 Worker

Hono で認可開始、認可コードの交換、トークン更新を扱います。
譜面検索とプロフィール取得はデスクトップアプリが osu! API に直接リクエストします。
Worker にはユーザーのトークンを保存しません。

## ローカルで確認する

[osu! のアカウント設定](https://osu.ppy.sh/home/account/edit#oauth) で OAuth アプリを登録します。
コールバック URL は `http://localhost:5180/auth/osu/callback` に設定します。
ブラウザからデスクトップアプリに直接戻るため、本番も同じ URL です。

`apps/auth/.dev.vars` に以下の値を設定します。
このファイルは Git の管理対象外です。

```dotenv
OSU_CLIENT_ID=12345
OSU_CLIENT_SECRET=replace-me
```

リポジトリのルートで次のコマンドを実行します。

```sh
vp install
vp run auth#dev
```

別のターミナルでデスクトップアプリを起動します。

```sh
OSU_AUTH_URL=http://127.0.0.1:8787 vp run desktop#dev
```

設定画面で ChatGPT にログインし、「osu!で続ける」から連携を許可します。
旧版でログイン済みの場合も、初回は改めて `identify public` の認可が必要です。
認証情報は接続先と ChatGPT アカウントごとに OS のキーチェーンに保存します。
選曲時に有効期限まで 2 分以内なら両トークンを更新します。

## 公開する

`vp run auth#build` で型チェックとデプロイのドライランができます。
公開先は Cloudflare で管理する `auth.bikkuri.blog` です。
対象のアカウントとドメインを確認してから、以下を実行します。
認証情報はプロンプトに入力します。

```sh
vp -C apps/auth exec wrangler login
vp -C apps/auth exec wrangler secret put OSU_CLIENT_ID
vp -C apps/auth exec wrangler secret put OSU_CLIENT_SECRET
vp run auth#deploy
```

別のドメインを使用する場合は `wrangler.jsonc` のルートとデスクトップのビルド時環境変数 `OSU_AUTH_URL` を合わせて変更します。
リリースビルドは HTTPS のみ許可します。
