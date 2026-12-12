# Vite+ Monorepo Starter

A starter for creating a Vite+ monorepo.

## Development

- Check everything is ready:

```bash
vp run ready
```

- Run the tests:

```bash
vp run -r test
```

- Build the monorepo:

```bash
vp run -r build
```

- Run the development server:

```bash
vp run dev
```

## リレーのローカル起動

mise を有効にしたシェルで、リポジトリのルートから次のコマンドを実行します。
`mise i` は `mise.toml` に指定した Go をインストールします。

```bash
mise i
cd apps/relay
go run .
```

Nostr クライアントで `ws://127.0.0.1:8080/` に接続できます。
購読すると、条件に一致する保存済みの投稿が届き、`EOSE` の後は新しい投稿がリアルタイムで届きます。

リレーは起動したディレクトリの `./data/`（上記の手順では `apps/relay/data/`）に Badger で投稿を保存します。
一時イベント（kind 20000〜29999）は保存しません。
長文記事（kind 30023）は同じ著者の同じ `d` タグごとに最新版だけを保存します。
編集するには、同じ鍵と `d` タグを使い、`created_at` を前回より新しくして署名した記事を送信します。

リレーは待ち受けの開始・終了とエラーを標準出力に記録します。
通常はテキスト形式で、`APP_ENV=production go run .` で起動すると JSON 形式になります。
Badger のログは標準エラー出力に記録されます。

### リレーの構成

- `websocket.go` は接続ごとの送受信と終了処理を担当します。
- `relay.go` は署名を検証し、`EVENT`（投稿）、`REQ`（購読）、`CLOSE`（購読解除）を処理します。
- `repository.go` は保存と検索のインターフェース、記事の識別・削除の条件を定義します。
- `badger.go` は保存と検索を実装します。
  小規模なローカル利用を想定し、更新時や検索時に投稿を順に走査します。

旧リレーのデータがある場合、初回起動時に同じ Badger 内の別のキーにコピーします。
旧データは残りますが、移行後の更新は旧形式には反映されません。
移行は単一のトランザクションで行うため、容量を超えると起動に失敗します。
