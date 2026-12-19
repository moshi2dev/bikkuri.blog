#!/usr/bin/env bash
set -euo pipefail

# OpenCode から渡されるコマンドの解釈はコンテナ内の Bash だけが行う。
[[ $# == 2 && $1 == -c ]] || exit 2
root="$RUNNER_TEMP/source"
[[ $PWD == "$root" || $PWD == "$root/"* ]] || exit 1
cwd=$PWD
work=$(mktemp -d "$RUNNER_TEMP/command.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cp -R "$root/." "$work/"

# インストール済みの依存関係だけを元の相対位置に読み取り専用で渡す。
cd "$GITHUB_WORKSPACE"
mounts=()
for dir in node_modules apps/*/node_modules packages/*/node_modules; do
  if [[ -d $dir ]]; then
    mounts+=(-v "$PWD/$dir:$root/$dir:ro")
  fi
done
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" --pids-limit 256 -e HOME=/tmp -e CI=true \
  -v "$work:$root" "${mounts[@]}" -w "$cwd" node:24-bookworm \
  timeout -k 5s 110s bash -c 'export PATH="$1/node_modules/.bin:$PATH"; exec bash -c "$2"' bash "$root" "$2"
