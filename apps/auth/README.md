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

`apps/desktop/.env.local.example` を `apps/desktop/.env.local` にコピーします。
すでにファイルがある場合は `OSU_AUTH_URL=http://127.0.0.1:8787` の行だけを追加します。
別のターミナルでデスクトップアプリを起動します。

```sh
vp run desktop#dev
```

設定画面で ChatGPT にログインし、「osu!で続ける」から連携を許可します。
旧版でログイン済みの場合も、初回は改めて `identify public` の認可が必要です。
認証情報は接続先と ChatGPT アカウントごとに OS のキーチェーンに保存します。
選曲時に有効期限まで 2 分以内なら両トークンを更新します。

## 公開する

`vp run auth#build` で型チェックとデプロイのドライランができます。
対象の Cloudflare アカウントを確認してから、以下を実行します。
認証情報はプロンプトに入力します。

```sh
vp -C apps/auth exec wrangler login
vp -C apps/auth exec wrangler secret put OSU_CLIENT_ID
vp -C apps/auth exec wrangler secret put OSU_CLIENT_SECRET
vp run auth#deploy
```

公開後は `workers.dev` の URL をそのまま利用できます。
独自ドメインを使う場合は Cloudflare ダッシュボードで対象の Worker を開き、Settings → Domains & Routes → Add → Custom Domain から登録します。

デスクトップのビルド時に `OSU_AUTH_URL` へ公開先の HTTPS URL を指定します。
環境変数は `apps/desktop/.env.local` より優先されます。
接続先を変更したらデスクトップアプリを再ビルドします。
未設定の場合は osu! の接続時に設定を促すエラーが表示されます。
