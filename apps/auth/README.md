# osu! 認証用 Worker

Desktop 版と Web 版で同じ OAuth アプリを使い、認可開始と認可コードの交換をこの Worker で行います。
Desktop 版のトークン更新も扱います。
この Worker にはユーザーのトークンを保存しません。

## エンドポイント

ベース URL はローカルが `http://127.0.0.1:8787`、本番が `https://osu-auth.bikkuri.moshi2.dev` です。

| メソッド | パス             | 用途                           | 必須パラメーター                   | 成功時                       |
| -------- | ---------------- | ------------------------------ | ---------------------------------- | ---------------------------- |
| GET      | `/osu/authorize` | 認可を開始する                 | クエリに `state`、`code_challenge` | 302 で osu! の認可画面へ移動 |
| POST     | `/osu/token`     | 認可コードをトークンに交換する | JSON に `code`、`code_verifier`    | 200 でトークンを返す         |
| POST     | `/osu/refresh`   | トークンを更新する             | JSON に `refresh_token`            | 200 で新しいトークンを返す   |

認可には PKCE の `S256` とスコープ `identify public` を使います。
公開 API では常にデスクトップアプリに戻ります。
Web 版の Worker は [Service Binding](https://developers.cloudflare.com/workers/runtime-apis/context/#props) の `props.client` に `web` を指定し、設定済みの `APP_ORIGIN` で内部リクエストを組み立てます。
認可開始とコード交換のどちらにも同じコールバック URL を使います。

両方の POST で `Content-Type: application/json` を指定します。
レスポンスには `access_token`、`refresh_token`、有効期間を秒で表す `expires_in` が含まれます。
更新後は両方のトークンを新しい値に置き換えます。

### エラーの見分け方

| HTTP ステータス | 確認すること                                                                            |
| --------------- | --------------------------------------------------------------------------------------- |
| 400             | 必須パラメーターの不足や形式の誤り                                                      |
| 401             | osu! が `invalid_grant` を返したため、再ログインが必要                                  |
| 413             | POST 本文が 16 KiB を超えている                                                         |
| 415             | POST の Content-Type が `application/json` 以外                                         |
| 502             | osu! への通信失敗、トークン交換の拒否、応答形式の不一致                                 |
| 503             | Worker の `OSU_CLIENT_ID` が未設定または数字以外、あるいは `OSU_CLIENT_SECRET` が未設定 |

## osu! のコールバック URL

[osu! のアカウント設定](https://osu.ppy.sh/home/account/edit#oauth) で既存の OAuth アプリの Application Callback URLs に次の 2 行を登録します。
Desktop 版の URL はそのまま残します。
Client Secret の再生成は不要です。

```text
http://localhost:5180/auth/osu/callback
https://bikkuri-blog.moshi2.dev/auth/osu/callback
```

## ローカルで確認する

以下は Desktop 版の手順です。
Web 版は [Web 版の開発手順](../web/README.md#開発) を参照してください。

リポジトリのルートで次のコマンドを実行します。
既存の設定ファイルは上書きしません。

```sh
vp install
cp -n apps/auth/.env.example apps/auth/.dev.vars
cp -n apps/desktop/.env.local.example apps/desktop/.env.local
```

- Worker の `apps/auth/.dev.vars` に、osu! で発行された `OSU_CLIENT_ID` と `OSU_CLIENT_SECRET` を設定します。
  このファイルは Git の管理対象外です。
- デスクトップの `apps/desktop/.env.local` に `OSU_AUTH_URL=http://127.0.0.1:8787` があることを確認します。
  既存の設定にこの項目がなければ追加します。

Worker を起動します。

```sh
vp run auth#dev
```

別のターミナルでデスクトップアプリを起動します。

```sh
vp run desktop#dev
```

設定画面で ChatGPT にログインし、「osu!で続ける」から連携を許可します。
旧版でログイン済みの場合も、初回は改めて `identify public` の認可が必要です。
認証情報は接続先と ChatGPT アカウントごとに OS のキーチェーンに保存します。
選曲時に有効期限まで 2 分以内なら両トークンを更新します。

## GitHub Actions で公開する

[Deploy auth](../../.github/workflows/auth.yml) は `main` への push で `apps/auth/` 配下の Markdown 以外のファイルか、ワークフロー自体が変わったときに実行されます。
認証用のテストとビルドが成功すると、`vp run auth#deploy` で Worker を公開します。
共通の依存関係だけを更新した場合や再デプロイが必要な場合は、GitHub の Actions → Deploy auth → Run workflow で `main` を選びます。

### 初回設定

GitHub の Settings → Secrets and variables → Actions で次の 2 項目を Repository secrets に登録します。

| 名前                    | 値                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID` | `moshi2.dev` を管理する Cloudflare アカウントの ID                                      |
| `CLOUDFLARE_API_TOKEN`  | 対象アカウントの Worker と `moshi2.dev` のカスタムドメインをデプロイできる API トークン |

ローカルでは `vp run auth#build` で公開せずに型チェックとドライランを実行できます。

### Cloudflare Workers に登録する Secrets

初回デプロイ後、Cloudflare の Workers & Pages → bikkuri-auth → Settings → Variables and Secrets を開きます。
Add から種類に **Secret** を選び、同じ [osu! OAuth アプリ](https://osu.ppy.sh/home/account/edit#oauth) で発行した次の 2 項目を登録し、Deploy で反映します。

| 名前                | 登録する値        | 用途                                     |
| ------------------- | ----------------- | ---------------------------------------- |
| `OSU_CLIENT_ID`     | Client ID（数字） | 認可、コード交換、更新でアプリを識別する |
| `OSU_CLIENT_SECRET` | Client Secret     | コード交換と更新でアプリを認証する       |

`apps/auth/.dev.vars` の値は本番に自動転送されません。
実際の値は `wrangler.jsonc` や Git に含めず、Cloudflare 側で管理します。
以後のコードのデプロイでもこの 2 項目は保持されます。

### デスクトップの接続先

デプロイ時に Wrangler が `osu-auth.bikkuri.moshi2.dev` を Worker のカスタムドメインとして登録します。
デスクトップのビルド時に `OSU_AUTH_URL=https://osu-auth.bikkuri.moshi2.dev` を指定します。
環境変数は `apps/desktop/.env.local` より優先されます。
接続先を変更したらデスクトップアプリを再ビルドします。
未設定の場合は osu! の接続時に設定を促すエラーが表示されます。
