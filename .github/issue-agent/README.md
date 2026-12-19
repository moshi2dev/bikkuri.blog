# Issue Agent

書き込み権限のある人が Issue を新規作成すると、ラベルなしで自動的に起動します。
既存の Issue や書き込み権限のない人が作成した Issue でも、書き込み権限のある人が内容を確認して `opencode` ラベルを付けると起動します。
作成時またはラベル付与時のタイトルと本文、関連するコードをさくらの AI Engine に送信します。
コメントは対象外です。
リポジトリの Actions シークレットに既存の `SAKURA_TOKEN` を使います。

- OpenCode は `preview/Kimi-K2.7-Code` でコードを検索、編集します。
  シェルの実行と GitHub への書き込みは許可していません。
- ネットワークを切ったコンテナで `vp check --fix` と `vp test` を実行します。
  失敗した場合はログの末尾を渡して一度だけ修正を試みます。
- 検証を通過すると、別のジョブが通常の PR を作成します。
  `.github`、`.vite-hooks`、`.gitmodules` の変更は公開しません。
  PR 作成前に Issue を閉じた場合、タイトルや本文を編集した場合、すでに対応する PR がある場合は公開を中止します。
  ラベルで起動した場合は、ラベルを外しても公開を中止できます。

PR の差分を確認し、[GitHub Actions の実行を承認](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)してください。
画面変更のスクリーンショットや手動確認はレビュアーが補ってください。
マージは人が行い、その時点で Issue が閉じます。

失敗時は Actions の「Issue Agent」で実行ログを確認してください。
再実行するときは `opencode` ラベルを付けてください。
すでに付いている場合は外して付け直してください。
