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
# シェルが見つからないと OpenCode はホストのシェルに戻るため、先に確認する。
shell_path="$PWD/.github/issue-agent/container-shell.sh"
[[ -x $shell_path ]] || { echo "コンテナ用シェルがありません。" >&2; exit 1; }
OPENCODE_CONFIG_CONTENT=$(jq -cn --arg shell "$shell_path" '{shell: $shell, permission: {bash: "allow"}}')
export OPENCODE_CONFIG_CONTENT
# 1.19.6 の opencode.json では webfetch に URL パターンを指定できない。
export OPENCODE_PERMISSION='{"webfetch":{"*":"deny","https://*":"allow"}}'

prompt="$RUNNER_TEMP/prompt"
cat .github/issue-agent/prompt.md > "$prompt"
jq -r '.issue | "#\(.number) \(.title)\n\(.body // "")"' "$GITHUB_EVENT_PATH" >> "$prompt"

# 生成されたコードはネットワークとシークレットのないコンテナ内でのみ実行する。
run_vp() {
  docker run --rm --network none --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI=true \
    -v "$work:/work" -w /work node:24-bookworm node_modules/.bin/vp "$@" > "$RUNNER_TEMP/check.log" 2>&1
}

# イメージ取得に失敗した場合はモデルを呼び出さない。
docker pull node:24-bookworm
for attempt in 1 2; do
  opencode run --pure --dir "$source_dir" --format json --title "Issue #$ISSUE_NUMBER" < "$prompt" |
    jq -esr '
      [.[] | select(.type == "step_finish").part] as $steps |
      ([$steps[].tokens.input] | add) as $input |
      ([$steps[].tokens.output] | add) as $output |
      ("OpenCode steps=\($steps | length) input=\($input) output=\($output)\n" | stderr) as $_ |
      $steps[-1] as $finish |
      if any(.[]; .type == "error") or $finish.reason != "stop" then error("OpenCode did not finish")
      else
        [.[] | select(.type == "text" and .part.messageID == $finish.messageID) | .part.text]
        | join("\n") | gsub("\r\n"; "\n") | sub("^\\s+"; "")
        | split("\n")
        | .[0] |= ((. // "") | sub("^#+\\s+"; "") | gsub("^[*`]+|[*`\\s]+$"; ""))
        | join("\n")
      end
    ' > "$RUNNER_TEMP/answer"

  # キャッシュを含む検証時の書き込みは次の OpenCode 実行に持ち込まない。
  work="$RUNNER_TEMP/check-$attempt"
  cp -R "$source_dir" "$work"
  for dir in node_modules apps/*/node_modules packages/*/node_modules; do
    if [[ -d $dir ]]; then
      cp -R "$dir" "$work/$dir"
    fi
  done
  # 整形後の差分を保存し、テストが生成したファイルは含めない。
  status=0
  run_vp check --fix || status=$?
  if [[ $status == 0 ]]; then
    git --work-tree="$work" add -A -- . ':!**/node_modules/**'
    run_vp test || status=$?
  fi
  if [[ $status == 0 ]]; then
    git diff --cached --check
    git diff --cached --binary > "$solution/changes.patch"
    if [[ ! -s $solution/changes.patch ]]; then
      echo "変更がありません。OpenCode の最終回答（冒頭）" >&2
      jq -Rrs '"回答 " + (.[:500] | gsub("[[:cntrl:]]|##"; " "))' "$RUNNER_TEMP/answer" >&2
      exit 1
    fi
    # 回答の書式だけを理由に、検証済みの差分を捨てたり再生成したりしない。
    title=$(head -n 1 "$RUNNER_TEMP/answer")
    if grep -Eq '^[a-z]+(\([a-z0-9_-]+\))?!?: .+' <<< "$title"; then
      cp "$RUNNER_TEMP/answer" "$solution/message"
    else
      echo "Issue から PR タイトルを補います。"
      scope=$(git diff --cached --name-only | sed -nE 's#^(apps|packages)/([a-z0-9_-]+)/.*#(\2)#p' | sort -u)
      if [[ $scope == *$'\n'* ]]; then scope=""; fi
      jq -r --arg scope "$scope" '
        .issue.title | (if startswith("feat:") then "feat" else "fix" end)
        + $scope + ": " + sub("^(bug|fix|feat): *"; "")
      ' "$GITHUB_EVENT_PATH" > "$solution/message"
      cat "$RUNNER_TEMP/answer" >> "$solution/message"
    fi
    exit 0
  fi
  # Docker の起動失敗やシグナルによる終了をモデルに再調査させない。
  if (( status >= 125 || attempt == 2 )); then
    tail -c 16000 "$RUNNER_TEMP/check.log" >&2
    exit "$status"
  fi
  # 会話履歴や成功した工程のログは渡さず、変更済みのファイルから再開する。
  {
    echo "実装済みです。次の変更ファイルと検証エラーに絞って修正してください。"
    git --work-tree="$source_dir" status --porcelain --untracked-files=all | sed -n '1,30p'
    echo "検証ログ末尾"
    tail -c 4000 "$RUNNER_TEMP/check.log"
  } >> "$prompt"
done
