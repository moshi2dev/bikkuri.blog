# Issue Agent

書き込み権限のある人が、内容を確認した未解決の Issue に `opencode` ラベルを付けると起動します。
ラベルを付けた時点のタイトルと本文、関連するコードをさくらの AI Engine に送信します。
コメントは対象外です。
リポジトリの Actions シークレットに既存の `SAKURA_TOKEN` を使います。

- OpenCode は `preview/Kimi-K2.7-Code` でコードを検索、編集します。
  シェルの実行と GitHub への書き込みは許可していません。
- ネットワークを切ったコンテナで `vp check --fix` と `vp test` を実行します。
  失敗した場合はログの末尾を渡して一度だけ修正を試みます。
- 検証を通過すると、別のジョブが通常の PR を作成します。
  `.github`、`.vite-hooks`、`.gitmodules` の変更は公開しません。
  PR 作成前にラベルを外すか、Issue のタイトルや本文を編集すると公開を中止します。
  すでに Issue を閉じる PR がある場合も停止します。

PR の差分を確認し、[GitHub Actions の実行を承認](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)してください。
画面変更のスクリーンショットや手動確認はレビュアーが補ってください。
マージは人が行い、その時点で Issue が閉じます。

失敗時は Actions の「Issue Agent」で実行ログを確認してください。
Issue の内容を修正して再実行するときは、ラベルを外して付け直してください。
