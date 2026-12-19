#!/usr/bin/env bash
set -euo pipefail

permission=$(gh api "repos/$GITHUB_REPOSITORY/collaborators/$GITHUB_ACTOR/permission" --jq .permission)
if [[ $permission != admin && $permission != write ]]; then
  echo "ラベルを付けたユーザーに書き込み権限がありません。" >&2
  exit 1
fi

# ラベルを付けた人が確認した内容だけを対象にする。
gh issue view "$ISSUE_NUMBER" --json state,labels,title,body,closedByPullRequestsReferences |
  jq -e --slurpfile event "$GITHUB_EVENT_PATH" '
    .state == "OPEN" and any(.labels[]; .name == "opencode") and
    .title == $event[0].issue.title and .body == ($event[0].issue.body // "") and
    (.closedByPullRequestsReferences | length == 0)
  ' >/dev/null || {
    echo "Issue の状態、ラベル、本文、対応中の PR を確認してください。" >&2
    exit 1
  }
