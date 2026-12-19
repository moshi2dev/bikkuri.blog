#!/usr/bin/env bash
set -euo pipefail
: "${SAKURA_TOKEN:?Set the SAKURA_TOKEN repository secret}"

# OpenCode には Git の管理情報や依存パッケージを渡さない。
source_dir="$RUNNER_TEMP/source"
solution="$RUNNER_TEMP/solution"
mkdir "$source_dir" "$solution"
git checkout-index --all --prefix="$source_dir/"
export OPENCODE_CONFIG="$PWD/.github/issue-agent/opencode.json"
export OPENCODE_DISABLE_PROJECT_CONFIG=1
export OPENCODE_DISABLE_MODELS_FETCH=1

prompt="$RUNNER_TEMP/prompt"
cat .github/issue-agent/prompt.md > "$prompt"
jq '.issue | {number, title, body}' "$GITHUB_EVENT_PATH" >> "$prompt"

# 生成されたコードはネットワークとシークレットのないコンテナ内でのみ実行する。
run_vp() {
  docker run --rm --network none --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI=true \
    -v "$work:/work" -w /work node:24-bookworm node_modules/.bin/vp "$@"
}

for attempt in 1 2; do
  opencode run --pure --dir "$source_dir" --format json --title "Issue #$ISSUE_NUMBER" < "$prompt" |
    jq -esr '
      last(.[] | select(.type == "step_finish")).part as $finish |
      if any(.[]; .type == "error") or $finish.reason != "stop" then error("OpenCode did not finish")
      else last(.[] | select(.type == "text" and .part.messageID == $finish.messageID)).part.text end
    ' > "$solution/message"
  title=$(head -n 1 "$solution/message")
  if ! grep -Eq '^[a-z]+(\([a-z0-9_-]+\))?!?: .+' <<< "$title"; then
    echo "対応保留、または PR タイトルが不正です。" >&2
    exit 1
  fi

  # キャッシュを含む検証時の書き込みは次の OpenCode 実行に持ち込まない。
  work="$RUNNER_TEMP/check-$attempt"
  cp -R "$source_dir" "$work"
  for dir in node_modules apps/*/node_modules packages/*/node_modules; do
    if [[ -d $dir ]]; then
      cp -R "$dir" "$work/$dir"
    fi
  done
  # 整形後の差分を保存し、テストが生成したファイルは含めない。
  if run_vp check --fix > "$RUNNER_TEMP/check.log" 2>&1 &&
    git --work-tree="$work" add -A -- . ':!**/node_modules/**' &&
    run_vp test >> "$RUNNER_TEMP/check.log" 2>&1; then
    git diff --cached --check
    git diff --cached --binary > "$solution/changes.patch"
    if [[ ! -s $solution/changes.patch ]]; then
      echo "変更がありません。" >&2
      exit 1
    fi
    exit 0
  fi
  echo "検証に失敗しました。現在の修正を見直してください。検証ログ末尾" >> "$prompt"
  tail -c 16000 "$RUNNER_TEMP/check.log" >> "$prompt"
done
tail -c 16000 "$RUNNER_TEMP/check.log" >&2
exit 1
