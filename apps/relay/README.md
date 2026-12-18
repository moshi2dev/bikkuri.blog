# びっくりブログの Nostr リレー

署名済みの投稿を保存し、購読中のクライアントに WebSocket で配信するローカル開発用のリレーです。
[起動手順と接続先](../../README.md#リレーのローカル起動) はトップの README にあります。

## Compose で Caddy と一緒に起動する

以下は `apps/relay` で実行します。
Podman には `podman-compose` などの Compose プロバイダーが必要です。
Docker Compose を使う場合は `sudo podman compose` を `docker compose` に読み替えてください。

ホストの Caddy などが TCP 80・443 番を使用している場合は、先に停止してください。
初回は設定例をコピーします。

```bash
cp .env.example .env
sudo podman compose up -d --build
sudo podman compose logs -f
```

既定では `ws://<サーバーの IP アドレス>/` で暗号化せずに試験公開します。
外部から接続できる人は誰でも署名済みのイベントを投稿できます。
リレーの 8080 番はホストに公開しません。

`.env.example` の `RELAY_ORIGIN_PATTERNS` は開発環境とビルド済みのデスクトップアプリに対応しています。
別のホストで配信する Web アプリからも接続する場合は、そのホスト名をカンマ区切りで追加してください。

WSS を使うには、ドメインの DNS をサーバーに向け、外部から TCP 80・443 番に接続できるようにします。
`.env` の `RELAY_DOMAIN` を `relay.bikkuri.blog` などのホスト名に変更し、次のコマンドで反映します。

```bash
sudo podman compose up -d
npx --yes wscat -c wss://relay.bikkuri.blog/
```

接続後に下記の「記事を購読する」の例を送り、`EOSE` が返ることを確認します。
停止とコンテナの削除には `sudo podman compose down` を使います。
記事と証明書は名前付きボリュームに残ります。
`go run` で使う `./data/` の記事は自動で移行されません。

## 起動時の設定

環境変数で設定を上書きできます。
未設定または空文字の場合は既定値を使います。

| 環境変数                    | 既定値                    | 用途                                                                                                 |
| --------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `APP_ENV`                   | 空文字                    | `production` のときだけログを JSON で出力                                                            |
| `RELAY_ADDR`                | `127.0.0.1:8080`          | 待ち受けアドレスとポート                                                                             |
| `RELAY_DATA_DIR`            | `./data`                  | Badger の保存先                                                                                      |
| `RELAY_ORIGIN_PATTERNS`     | `localhost:*,127.0.0.1:*` | WebSocket で同一ホストに加えて許可する Origin のホストパターン（スキームを除き、カンマ区切りで指定） |
| `RELAY_READ_HEADER_TIMEOUT` | `5s`                      | HTTP ヘッダーの読み取り制限時間                                                                      |
| `RELAY_WRITE_TIMEOUT`       | `10s`                     | WebSocket のメッセージ 1 件の書き込み制限時間                                                        |
| `RELAY_SHUTDOWN_TIMEOUT`    | `5s`                      | HTTP サーバーの終了待ち時間                                                                          |

タイムアウトには `500ms` や `1m` など、単位付きの正の時間を指定します。
例えば、`apps/relay` で次のように起動すると、ポートと保存先だけを変更できます。

```bash
RELAY_ADDR=127.0.0.1:9090 RELAY_DATA_DIR=./data/dev go run ./cmd/relay
```

## 記事を購読する

WebSocket で次の JSON を送ると、最新の長文記事を最大 10 件取得し、その後の新着記事や編集も購読できます。

```json
["REQ", "articles", { "kinds": [30023], "limit": 10 }]
```

`articles` はクライアントが指定する購読 ID です。
保存済みの記事は 1 件ずつ `EVENT` で届き、送信が終わると `["EOSE", "articles"]` が届きます。
新着だけを購読する場合は `limit` に `0` を指定します。

購読を解除するには、同じ接続で次の JSON を送ります。

```json
["CLOSE", "articles"]
```

## 投稿・編集・削除

クライアントは署名済みのイベントを `["EVENT", イベントオブジェクト]` の形式で送ります。
リレーはイベント ID と署名を検証し、`OK` で受付結果を返します。
投稿者の制限やログイン認証はありません。

長文記事（kind 30023）は同じ著者の同じ `d` タグごとに最新版だけを保存します。
編集するには、同じ鍵と `d` タグを使い、`created_at` を前回より新しくして署名した記事を送信します。

記事を削除するには、著者が署名した削除リクエスト（kind 5）で、対象のイベント ID を `e` タグに指定するか、記事のアドレスを `a` タグに指定します。

## 保存先

既定では、リレーは起動したディレクトリの `./data/`（トップの手順では `apps/relay/data/`）に Badger で投稿を保存します。
一時イベント（kind 20000〜29999）は保存しません。

## 実装の構成

コードコメントの NIP 番号は [Nostr の仕様書リポジトリ](https://github.com/nostr-protocol/nips) にある各仕様の番号に対応します。

- `websocket.go` は接続ごとの送受信と終了処理を担当します。
- `relay.go` は `EVENT`（投稿）、`REQ`（購読）、`CLOSE`（購読解除）を処理します。
- `event.go` は署名と有効期限を検証し、記事の置換・削除や重複の判定を行います。
- `repository.go` は保存と検索のインターフェース、検索件数の上限、保存時のエラーを定義します。
- `badger.go` は保存と検索を実装します。
  小規模なローカル利用を想定し、更新時や検索時に投稿を順に走査します。
