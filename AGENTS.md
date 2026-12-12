# AGENTS.md

このプロジェクト「びっくりブログ」は、Generative UI のブログシステムです。nostr で記事を配信し、JPYC で投げ銭（びっくりバン）をつけることができます。

## ルール

- Markdown のルール
  - 英単語と日本語の間には半角スペースを空ける。
  - 地の文は差分を見やすくするために句点で改行する。
- Git 作業のルール
  - 新しい作業を開始するときはブランチを作る。
    - 原則として、`main` かどうかにかかわらず、最新のコミットからブランチを切る。
    - 未マージのブランチに修正を加える場合は、そのブランチで作業する。
  - コミットは、人間が読みやすいように、意味のあるひとまとまりでこまめに行う。
    - テストが通っていない状態や作りかけの状態でもコミットしてよい。
  - コミットメッセージは日本語で書き、Conventional Commits 形式にする。
    - 変更対象が `apps/<name>/` または `packages/<name>/` の中にある場合は、その `<name>` を scope にする。
    - ルート直下のファイルだけを変更する場合は、scope を付けない。
    - 例: `feat(web): 記事一覧を追加`、`fix(utils): 型定義を修正`、`fix: mise の tool 名を修正`
- PR にコミットハッシュを記載するときは、省略せずに載せる。
  GitHub が自動で省略表示し、該当コミットへのリンクを貼る。

### Git/GitHub の使い方

- GitHub に対する操作には、必ず `gh` コマンドを使う。
- PR の粒度
  - 1 つの PR では 1 つの関心事だけを扱う。
  - 1 つの PR に実装とテストをまとめる。
  - 1 つの PR は 300 行程度までを目安とする。
    自動生成ファイルなどは行数に含めない。
- PR 作成
  - 指示を受けてから PR を作成する。
  - PR のタイトルは、コミットメッセージと同じ scope の規則に従い、Conventional Commits 形式で日本語の要約を書く。
    - `apps/<name>/` または `packages/<name>/` の変更には `<name>` を scope にし、ルート直下の変更には scope を付けない。
    - 例 `feat(web): 記事一覧を追加`、`fix(utils): 型定義を修正`、`fix: mise の tool 名を修正`
  - レビュー指摘などへの対応を判断するときは、資料や議論を優先する。
    不明な場合は質問する。
  - Stacked PR には `gh stack link`、`gh stack sync`、`gh stack merge` を使う。
  - AI による PR のマージは禁止する。
- PR 本文
  - テンプレートに従って記載する。
  - PR のマージ時に完了する対応 Issue は `Closes owner/repository#番号` 形式で記載し、自動で閉じるようにする。
  - PR 更新時は実装に合わせて本文も修正する。
  - `pnpm lint` の結果など、CI の結果を見ればわかることは記載しない。
  - 画面の変更を含む PR にはスクリーンショットを添付する。
    - Playwright MCP でスクリーンショットを撮影する。
    - 表などを適度に用いて、画像が大きくなりすぎないようにする。
    - `gh pr edit --attach` を使って PR 本文に画像を添付する。
    - アプリの動作に不要なスクリーンショットはコミットしない。
- レビューコメントへの返信
  - 返信前にコメントの種類を確認する。
    PR のインラインレビューコメントと PR 会話欄の通常コメントには別の API を使う。
  - インラインレビューコメントは `gh api repos/{owner}/{repo}/pulls/{number}/comments` で確認する。
    返信は `pulls/{number}/comments/{comment_id}/replies` に投稿する。
  - PR 会話欄の通常コメントは `gh pr view {number} --json comments` または `issues/{number}/comments` で確認する。
    インライン返信 API は使わず、`gh pr comment {number} --body-file ...` で返信する。
    必要に応じて元コメントへのリンクと投稿者へのメンションを含める。
  - ID だけでコメントの種類を推測せず、返信先の一覧とコメント本文を照合してから投稿する。
- PR の作成・更新後は CI の結果を確認し、失敗していれば修正などの対応を行う。

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
