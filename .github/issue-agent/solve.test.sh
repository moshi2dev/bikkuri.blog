#!/usr/bin/env bash
set -euo pipefail

# OpenCode と Docker の呼び出しを置き換え、一時リポジトリで検証する。
agent_dir=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q
mkdir -p .github/issue-agent
cp "$agent_dir"/{prompt.md,container-shell.sh} .github/issue-agent/
git add .github
git -c user.name=test -c user.email=test@example.org commit -qm base
export SAKURA_TOKEN=test ISSUE_NUMBER=1 GITHUB_EVENT_PATH="$tmp/event.json"
echo '{"issue":{"number":1,"title":"bug: 接続エラー"}}' > "$GITHUB_EVENT_PATH"

opencode() {
  jq -e --arg shell "$PWD/.github/issue-agent/container-shell.sh" \
    '.shell == $shell and .permission.bash == "allow"' <<< "$OPENCODE_CONFIG_CONTENT" >/dev/null || return 1
  jq -e '.webfetch == {"*":"deny","https://*":"allow"}' <<< "$OPENCODE_PERMISSION" >/dev/null || return 1
  echo call >> "$RUNNER_TEMP/calls"
  cat > "$RUNNER_TEMP/request"
  if [[ $scenario != empty ]]; then
    mkdir -p "$RUNNER_TEMP/source/apps/desktop"
    echo test > "$RUNNER_TEMP/source/apps/desktop/result"
  fi
  printf '%s\n' '{"type":"text","part":{"messageID":"other","text":"途中経過"}}'
  if [[ $scenario == formatted ]]; then
    printf '%s\n' '{"type":"text","part":{"messageID":"a","text":"\r\n## **fix(desktop): 修正**\r\n"}}'
  fi
  printf '%s\n' '{"type":"text","part":{"messageID":"a","text":"変更内容"}}'
  printf '%s\n' '{"type":"step_finish","part":{"messageID":"a","reason":"stop","tokens":{"input":50,"output":10}}}'
}

docker() {
  if [[ $1 == pull ]]; then [[ $scenario != pull_error ]]; return; fi
  if [[ $scenario == crash ]]; then return 134; fi
  if [[ ${!#} == test && $scenario == retry && ! -e $RUNNER_TEMP/failed ]]; then
    touch "$RUNNER_TEMP/failed"
    printf 'discard%05000d failure\n' 0
    return 1
  fi
  echo success
}

export -f opencode docker
export scenario RUNNER_TEMP
for scenario in formatted fallback retry crash pull_error empty; do
  RUNNER_TEMP="$tmp/$scenario"
  mkdir "$RUNNER_TEMP"
  export GIT_INDEX_FILE="$RUNNER_TEMP/index"
  git read-tree HEAD
  status=0
  bash "$agent_dir/solve.sh" || status=$?
  if [[ $scenario == pull_error ]]; then
    [[ $status != 0 && ! -e $RUNNER_TEMP/calls ]]
    continue
  fi
  if [[ $scenario == retry ]]; then
    [[ $(wc -l < "$RUNNER_TEMP/calls") -eq 2 ]]
    grep -q 'apps/desktop/result' "$RUNNER_TEMP/request"
    grep -q failure "$RUNNER_TEMP/request"
    if grep -Eq 'discard|success' "$RUNNER_TEMP/request"; then exit 1; fi
  else
    [[ $(wc -l < "$RUNNER_TEMP/calls") -eq 1 ]]
  fi
  case $scenario in
    crash) [[ $status == 134 ]]; continue ;;
    empty) [[ $status != 0 ]]; continue ;;
    formatted) title='fix(desktop): 修正' ;;
    *) title='fix(desktop): 接続エラー' ;;
  esac
  [[ $status == 0 && -s $RUNNER_TEMP/solution/changes.patch ]]
  [[ $(cat "$RUNNER_TEMP/solution/message") == "$title"$'\n変更内容' ]]
done
