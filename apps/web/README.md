# Web 版

Cloudflare Workers で Hono の API と Desktop 版と共通の Vue 画面を配信します。
閲覧・投稿には部内の Keycloak へのログインが必要です。
投稿先の Nostr リレーは Web の認証範囲外です。
タイトルや生成用のプロンプトには非公開の情報を書かないでください。

## 開発

リポジトリのルートで `vp install` を実行します。
`apps/web/.env.example` を `apps/web/.dev.vars` にコピーし、開発用の値を設定します。
Keycloak の開発用クライアントには `http://localhost:5176/auth/callback` を登録します。

osu! 連携を試す場合は `apps/auth/.env.example` を `apps/auth/.dev.vars` にコピーし、開発用の osu! の Client ID と Client Secret を設定します。
開発用の OAuth アプリには `http://localhost:5176/auth/osu/callback` を登録します。
`web#api` が両方の Worker を同時に起動します。

```bash
vp run web#build
vp run web#api
```

初回ビルドで Wrangler が配信する `dist` を用意します。
別のターミナルで次を実行し、`http://localhost:5176` を開きます。

```bash
VITE_TIP_NETWORK=anvil vp run web#dev
```

開発時の API は Vite 経由でローカルの Worker に届きます。
`web#api` は Wrangler のローカルモードで動くため、Cloudflare の Web 検索は利用できません。
さくらの AI Engine と Nostr リレーには実際に接続します。
ローカルのリレーを使う場合は `VITE_RELAY_URL=ws://127.0.0.1:8080/` を指定します。
テスト用の送金には [Anvil の起動手順](../../README.md#anvil-でびっくりバンを試す) を使います。

## 本番設定

[wrangler.jsonc](wrangler.jsonc) で独自ドメインと `APP_ORIGIN` を設定します。
既定の公開先は `https://bikkuri-blog.moshi2.dev` です。
リレー `wss://relay.moshi2.dev/` の `RELAY_ORIGIN_PATTERNS` に Web 版のアクセス元を許可します。

以下を Worker のシークレットに登録します。
ローカルの `.dev.vars` はデプロイに使われません。

| 名前                                           | 設定する内容                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `KEYCLOAK_ISSUER`                              | 部内の realm の発行者 URL                                                                   |
| `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | 認可コードフローと PKCE S256 を利用できる機密クライアント                                   |
| `SESSION_SECRET`                               | Cookie 用に安全にランダム生成した 32 バイト以上の値を文字列にしたもの                       |
| `SAKURA_TOKEN`                                 | [さくらの AI Engine](https://manual.sakura.ad.jp/cloud/ai-engine/02-howto.html) の API キー |

- Keycloak のコールバックは `https://bikkuri-blog.moshi2.dev/auth/callback` です。
  クライアントにログインできる全員が生成 API を使えるため、部員に限定されていることを確認します。
- osu! の認証は Service Binding の `OSU_AUTH` から同じアカウントの `bikkuri-auth` を呼び出します。
  [既存の OAuth アプリに Web 用のコールバック URL を追加](../auth/README.md#osu-のコールバック-url) し、認証用 Worker を先に公開してください。
  `OSU_CLIENT_ID` と `OSU_CLIENT_SECRET` は `bikkuri-auth` だけに登録します。
  設定から連携し、有効期限が切れたら再接続します。
  音源はブラウザから osu.direct に直接リクエストします。
  公開前に音源の利用条件を確認してください。
- [Cloudflare Web Search](https://developers.cloudflare.com/web-search/how-to-use/) は AI Gateway の `default` を使います。
  別のゲートウェイを使うときは `AI_GATEWAY_ID` を変更します。
  記事の生成時と Web 検索を有効にした質問では、さくらの AI Engine が検索語を決め、Worker が [Exa](https://developers.cloudflare.com/web-search/providers/) に検索語を送ります。
  1 回につき上位 5 件の説明文を各 3,000 文字まで渡し、モデルが追加調査を求めた場合のみ合計 3 回まで検索します。
  検索ごとにさくらとは別にクレジットを消費します。
- 生成と選曲は部員共通の API キーを使います。
  アプリ側で利用額を制限しないため、クーポン消化後の請求設定を確認してください。
- 公開してよいビルド設定は Desktop 版の `apps/desktop/.env.local` と共用します。
  [ウォレットの設定](../desktop/README.md) で `VITE_WALLETCONNECT_PROJECT_ID` と許可するドメインを確認します。
  配布ビルドの既定は Polygon 本番です。
  テストネットには `VITE_TIP_NETWORK=amoy` を指定します。
  `VITE_` で始まる変数には秘密情報を入れないでください。

`vp run web#build` で型検査、画面ビルド、Worker のドライランを行います。
Web 版に関連する変更が `main` に入ると、GitHub Actions の `Deploy web` が検証後に `bikkuri-web` を公開します。
手動で公開し直す場合も、`main` を指定して同じワークフローを実行します。
GitHub Actions には Cloudflare のアカウント ID と対象 Worker にデプロイできる API トークンを、`CLOUDFLARE_ACCOUNT_ID` と `CLOUDFLARE_API_TOKEN` として登録します。

## Web 検索の確認

ブラウザの開発者ツールで Network を開いてから記事を生成し、`/api/prompt` の応答末尾の `done` イベントを確認します。
キャッシュを表示した場合は検索も生成も行いません。

- `searches` に成功した検索の検索語と有効な結果件数を返します。
  検索履歴は記事のキャッシュには保存しません。
- `searchIncomplete` が `true` なら、追加調査に失敗し、取得済みの資料だけを使いました。
- `searchUnavailable` が `true` なら、検索処理に失敗し、資料なしで記事を生成しました。
- `citations` は検索結果のうち本文に URL が登場した資料です。
  空でも検索失敗とは限りません。

## ログインと投稿の鍵

ログインの有効期間は 1 時間です。
サインアウトすると Web 版のセッションと osu! 連携が解除され、Keycloak 自体のログインは維持されます。

Nostr の署名鍵はブラウザの IndexedDB に保存され、投稿と投げ銭で同じ公開鍵を使います。
同じブラウザプロファイルでは部内アカウントを切り替えても同じ鍵を使います。
共有端末ではプロファイルを分けてください。
サイトデータを消すと鍵は失われ、次回は別の鍵になります。

共有リンクを開くと、ログイン後に指定したリレーから記事を取得します。
「アプリで開く」はインストール済みの Desktop 版へ記事の識別子とリレーだけを渡します。
