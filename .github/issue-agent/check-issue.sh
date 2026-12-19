#!/usr/bin/env bash
set -euo pipefail

permission=$(gh api "repos/$GITHUB_REPOSITORY/collaborators/$GITHUB_ACTOR/permission" --jq .permission)
if [[ $permission != admin && $permission != write ]]; then
  echo "起動したユーザーに書き込み権限がないため、スキップします。"
  exit 0
fi

# 作成時またはラベル付与時に確認された内容だけを対象にする。
eligible=$(gh issue view "$ISSUE_NUMBER" --json state,labels,title,body,closedByPullRequestsReferences |
  jq --slurpfile event "$GITHUB_EVENT_PATH" '
    .state == "OPEN" and
    ($event[0].action == "opened" or any(.labels[]; .name == "opencode")) and
    .title == $event[0].issue.title and .body == ($event[0].issue.body // "") and
    (.closedByPullRequestsReferences | length == 0)
  ')
echo "eligible=$eligible" >> "$GITHUB_OUTPUT"
