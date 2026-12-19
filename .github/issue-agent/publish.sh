#!/usr/bin/env bash
set -euo pipefail

# 書き込み権限のあるジョブでは生成されたファイルを展開、実行しない。
solution="$RUNNER_TEMP/solution"
git apply --cached "$solution/changes.patch"
git diff --cached --quiet -- .github .vite-hooks .gitmodules || {
  echo "自動変更できないファイルが含まれています。" >&2
  exit 1
}

title=$(head -n 1 "$solution/message")
branch="opencode/issue-$ISSUE_NUMBER-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git commit -m "$title"
git push origin "HEAD:refs/heads/$branch"

cat <<EOF | gh pr create --base "$BASE" --head "$branch" --title "$title" --body-file -
## 変更内容

$(tail -n +2 "$solution/message")

## 関連 Issue

Closes $GITHUB_REPOSITORY#$ISSUE_NUMBER

## 動作確認

手動での動作確認は未実施です。

## スクリーンショット

未撮影です。
EOF
