#!/usr/bin/env bash
# Checks a pull request against the rules in AGENTS.md that protect the project's checks and
# its agreed acceptance tests.
#
# Usage: pr-guard.sh <base-sha> <head-sha> <head-branch-name>
#
# The script reads git objects only (diffs, trees and file contents). It never checks out,
# builds, installs or runs anything from the pull request. Both commits and the tags
# tests/<issue-key>/v<n> must already be present in the local repository. It needs jq to compare
# package.json. When jq is missing or does not run, or cannot read package.json at the merge base,
# the script stops with an error and exit code 2, so it gives no verdict.
#
# An issue key is capital letters and digits, a hyphen and a number, such as ROA-12. Paths are
# compared with the names below in lower case.
#
# It fails when the pull request:
#   - adds or changes a symbolic link or a gitlink (a submodule entry), anywhere. This is
#     checked before any content is read.
#   - changes anything under .github/, test/support/ or test/fixtures/
#   - changes scripts/check.sh, AGENTS.md, test/acceptance/README.md, vitest.config.mts,
#     tsconfig.json, tsconfig.typecheck.json, package-lock.json, docs/specification.md or
#     docs/requirements.md
#   - adds, in any folder, a file that a tool could load in place of a protected configuration:
#     another vitest.config.*, vite.config.* or vitest.workspace.*, an eslint.config.* other
#     than eslint.config.mjs at the top, or an .eslintrc or .eslintignore file
#   - changes .npmrc, .nvmrc, .node-version, .tool-versions, a .yarnrc file, .pnpmfile.cjs or
#     pnpm-workspace.yaml
#   - adds a tsconfig.json, tsconfig.*.json or package.json below the top folder
#   - adds .gitmodules or anything under .husky/
#   - adds or changes, in any folder, a file that coding agents or editors read as instructions
#     or settings: AGENTS.md, CLAUDE.md, GEMINI.md, .cursorrules, .mcp.json and the like, or
#     anything under .claude/, .cursor/, .codex/, .vscode/ or .devcontainer/
#   - changes the scripts, dependencies, devDependencies, peerDependencies,
#     optionalDependencies, overrides, bundledDependencies, bundleDependencies, workspaces, name,
#     exports, imports, main, module, type or browser fields of package.json, or deletes
#     package.json or leaves it not valid JSON
#   - comes from a branch under issue/ whose name does not start with an issue key and a slug
#   - leaves test/acceptance/<issue-key>/ different from the newest tag tests/<issue-key>/v<n>,
#     for the issue key in the branch name issue/<issue-key>-<slug> and for every other
#     acceptance directory the pull request touches. A directory whose name is not an issue key
#     fails, and directory names are compared with tag names as fixed text.
#   - changes an acceptance directory for which no tests/<issue-key>/v<n> tag exists
#   - deletes or renames a test file
#   - marks a test as skipped, focused, pending or expected to fail. test-markers.sh in this
#     folder holds these text checks.
#   - adds, changes or deletes anything under features/, a feature or step file (*.feature,
#     *.feature.md, *.steps.*) outside test/acceptance/<issue-key>/ for the issue key in the
#     branch name, a path through a folder named node_modules, an npm-shrinkwrap.json, a .tgz or
#     .tar archive, or a file under nodes/ or credentials/ other than .ts, .json, .svg and .png.
#     test-paths.sh in this folder holds these path checks.
# The code under nodes/ and credentials/ is not read here. node-imports.sh in this folder checks
# its imports, in a step of its own in guard.yml, and test/support/node-imports.test.mts runs the
# same check in every test run.
#
# pr-guard-test.sh tests the text checks and the path checks, and runs this script and
# node-imports.sh on commits of a temporary repository.
set -euo pipefail

# shellcheck source=test-markers.sh
source "$(dirname "${BASH_SOURCE[0]}")/test-markers.sh"
# shellcheck source=test-paths.sh
source "$(dirname "${BASH_SOURCE[0]}")/test-paths.sh"

if [ "$#" -ne 3 ]; then
	echo "Usage: $0 <base-sha> <head-sha> <head-branch-name>" >&2
	exit 2
fi

base_sha=$1
head_sha=$2
branch=$3

# Stops before any check when jq does not run, so that the package.json comparison below cannot
# pass for lack of it.
if ! jq -n 'true' >/dev/null 2>&1; then
	echo "::error::jq is needed to compare package.json and did not run. The pull request was not checked."
	exit 2
fi

failures=0
fail() {
	# File names come from the pull request. Line breaks are replaced so that a crafted name
	# cannot start a new workflow command line.
	local message=${1//$'\n'/ }
	message=${message//$'\r'/ }
	echo "::error::$message"
	failures=$((failures + 1))
}

merge_base=$(git merge-base "$base_sha" "$head_sha")

# The changed paths and the agreed tags are read into a file and a variable first, so that a
# failing git command stops this script instead of leaving a loop below with nothing to read.
diff_file=$(mktemp)
trap 'rm -f "$diff_file"' EXIT
git diff --no-renames --raw -z "$merge_base" "$head_sha" >"$diff_file"
agreed_tags=$(git tag --list --sort=-version:refname 'tests/*')

# The issue key from a branch named issue/<issue-key>-<slug>, or empty.
branch_key=''
if [[ "$branch" =~ ^issue/([A-Z][A-Z0-9]*-[0-9]+)-[A-Za-z0-9] ]]; then
	branch_key=${BASH_REMATCH[1]}
fi

# Test files: everything under features/ and everything under test/ except recorded responses.
is_test_file() {
	case "${1,,}" in
		test/fixtures/*) return 1 ;;
		test/* | features/*) return 0 ;;
		*) return 1 ;;
	esac
}

# Tree id of a directory at a commit or tag, or "none" when the directory does not exist.
tree_id() {
	git rev-parse --verify --quiet "$1:$2" || echo none
}

# The package.json fields that decide what the checks run, what gets installed and what a module
# name such as n8n-workflow/x leads to, as sorted JSON. Returns 1 when package.json at <commit> is
# missing or jq cannot read it.
package_sections() {
	local text
	text=$(git show "$1:package.json" 2>/dev/null) || return 1
	jq -S '{scripts, dependencies, devDependencies, peerDependencies, optionalDependencies,
		overrides, bundledDependencies, bundleDependencies, workspaces, name, exports, imports, main,
		module, type, browser}' <<<"$text" 2>/dev/null || return 1
}

touched_keys=()
package_json_changed=false

# --no-renames reports a rename as a deletion plus an addition, so renaming a test file counts
# as deleting it. Each entry is ":<old mode> <new mode> <old id> <new id> <status>" and a path.
while IFS= read -r -d '' entry && IFS= read -r -d '' path; do
	read -r _ new_mode _ _ status <<<"${entry#:}"
	lower=${path,,}

	# A symbolic link can point at a file outside the pull request, and a gitlink names a commit
	# that may not exist here. Nothing more is read for such an entry.
	if [ "$status" != "D" ]; then
		case "$new_mode" in
			120000)
				fail "$path: a symbolic link is not accepted in pull requests. Add the file itself."
				continue
				;;
			160000)
				fail "$path: a gitlink (a submodule entry) is not accepted in pull requests."
				continue
				;;
		esac
	fi

	case "$lower" in
		.github/* | test/support/* | test/fixtures/*)
			fail "$path: changes under .github/, test/support/ and test/fixtures/ are not accepted in pull requests." ;;
		scripts/check.sh | agents.md | test/acceptance/readme.md | vitest.config.mts | \
			tsconfig.json | tsconfig.typecheck.json | package-lock.json | \
			docs/specification.md | docs/requirements.md)
			fail "$path: this file is protected and is not changed in pull requests." ;;
		.npmrc | .nvmrc | .node-version | .tool-versions | .yarnrc* | .pnpmfile.cjs | pnpm-workspace.yaml)
			fail "$path: settings for Node.js and the package manager are not changed in pull requests." ;;
		.gitmodules | .husky/*)
			fail "$path: submodules and git hooks are not accepted in pull requests." ;;
		package.json)
			if [ "$path" = package.json ]; then
				package_json_changed=true
			else
				fail "$path: a file whose name differs from package.json only in letter case is not accepted in pull requests."
			fi
			;;
	esac

	# A tool may read its configuration from the folder of the file it works on, so these names
	# are rejected in every folder. The one exception is eslint.config.mjs at the top.
	if [ "$path" != "eslint.config.mjs" ]; then
		case "${lower##*/}" in
			vitest.config.* | vite.config.* | vitest.workspace.* | vitest.projects.*)
				fail "$path: the test configuration is vitest.config.mts. A file of this name could be loaded in its place." ;;
			eslint.config.* | .eslintrc | .eslintrc.* | .eslintignore)
				fail "$path: the lint configuration is eslint.config.mjs. A file of this name could be loaded in its place." ;;
		esac
	fi

	# Files that coding agents and editors read as instructions or settings, in every folder.
	case "$lower" in
		.claude/* | */.claude/* | .cursor/* | */.cursor/* | .codex/* | */.codex/* | .vscode/* | */.vscode/* | .devcontainer/* | */.devcontainer/*)
			fail "$path: settings for coding agents and editors are not accepted in pull requests." ;;
	esac
	case "${lower##*/}" in
		agents.md | agents.override.md | claude.md | claude.local.md | gemini.md | .cursorrules | .mcp.json | .clinerules | .windsurfrules | copilot-instructions.md)
			fail "$path: instructions and settings for coding agents are not changed in pull requests." ;;
	esac

	# The compiler settings and the package manifest live at the top and nowhere else.
	case "$lower" in
		*/tsconfig.json | */tsconfig.*.json | */package.json)
			fail "$path: a tsconfig or package.json below the top folder is not accepted in pull requests." ;;
	esac

	problem=$(path_problem "$path" "$branch_key")
	if [ -n "$problem" ]; then
		fail "$path: $problem"
	fi

	if [[ "$path" =~ ^test/acceptance/([^/]+)/ ]]; then
		touched_keys+=("${BASH_REMATCH[1]}")
	fi

	if [ "$status" = "D" ] && is_test_file "$path"; then
		fail "$path: deletes a test file. If a test is wrong, say so in the hand-over summary instead."
	fi

	if [ "$status" != "D" ] && is_test_file "$path"; then
		content=$(git show "$head_sha:$path")
		case "$lower" in
			*.feature)
				if feature_has_marker "$content"; then
					fail "$path: a scenario is tagged to be skipped, focused, pending or expected to fail."
				fi
				;;
			*.ts | *.mts | *.js | *.mjs | *.cts | *.cjs)
				if code_has_marker "$content"; then
					fail "$path: a test is marked skip, only, todo or fails, or made conditional."
				fi
				;;
		esac
	fi
done <"$diff_file"

if [ "$package_json_changed" = true ]; then
	if ! base_sections=$(package_sections "$merge_base"); then
		echo "::error::package.json at the merge base could not be read with jq. The pull request was not checked."
		exit 2
	fi
	if ! head_sections=$(package_sections "$head_sha"); then
		fail "package.json: the file at the head of the pull request is missing or is not valid JSON."
	elif [ "$base_sections" != "$head_sections" ]; then
		fail "package.json: the scripts, dependencies, devDependencies, peerDependencies, optionalDependencies, overrides, bundledDependencies, bundleDependencies, workspaces, name, exports, imports, main, module, type and browser fields are protected and are not changed in pull requests."
	fi
fi

# Keys to compare with their agreed tag: the key from the branch name, plus every acceptance
# directory the pull request touches.
keys=()
if [ -n "$branch_key" ]; then
	keys+=("$branch_key")
elif [[ "$branch" == issue/* ]]; then
	fail "Branch '$branch' must be named issue/<issue-key>-<slug>, with an issue key such as ROA-12, for example issue/ROA-12-hourly-forecast."
else
	echo "::notice::Branch '$branch' is not an issue branch. No issue key taken from it."
fi
keys+=("${touched_keys[@]+"${touched_keys[@]}"}")

declare -A seen=()
for key in "${keys[@]+"${keys[@]}"}"; do
	[ -n "${seen[$key]+x}" ] && continue
	seen[$key]=1
	dir="test/acceptance/$key"

	# A directory name comes from the pull request, so it is used only when it is an issue key,
	# and then only as fixed text.
	if [[ ! "$key" =~ ^[A-Z][A-Z0-9]*-[0-9]+$ ]]; then
		fail "$dir: is not named after an issue key such as ROA-12. Acceptance tests live in test/acceptance/<issue-key>/."
		continue
	fi

	# The newest tag named exactly tests/<key>/v<n>, so ROA-1 never picks up a tag of ROA-12.
	newest_tag=''
	while IFS= read -r tag; do
		number=${tag#"tests/$key/v"}
		if [ "$number" != "$tag" ] && [[ "$number" =~ ^[0-9]+$ ]]; then
			newest_tag=$tag
			break
		fi
	done <<<"$agreed_tags"
	head_tree=$(tree_id "$head_sha" "$dir")

	if [ -z "$newest_tag" ]; then
		base_tree=$(tree_id "$merge_base" "$dir")
		if [ "$head_tree" != "$base_tree" ]; then
			fail "$dir: changed, but no agreed tag tests/$key/v<n> exists for it."
		else
			echo "No agreed acceptance tests for $key (no tag tests/$key/v<n>)."
		fi
		continue
	fi

	tag_tree=$(tree_id "$newest_tag" "$dir")
	if [ "$head_tree" != "$tag_tree" ]; then
		fail "$dir: differs from the agreed acceptance tests in $newest_tag. Acceptance tests are not edited by the implementer."
		git diff --stat "$newest_tag" "$head_sha" -- "$dir" || true
	else
		echo "$dir matches $newest_tag."
	fi
done

if [ "$failures" -gt 0 ]; then
	echo "Guard failed with $failures problem(s)."
	exit 1
fi
echo "Guard passed."
