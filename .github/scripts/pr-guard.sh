#!/usr/bin/env bash
# Checks a pull request against the rules in AGENTS.md that protect the project's checks and
# its agreed acceptance tests.
#
# Usage: pr-guard.sh <base-sha> <head-sha> <head-branch-name>
#
# The script reads git objects only (diffs, trees and file contents). It never checks out,
# builds, installs or runs anything from the pull request. Both commits and the tags
# tests/<issue-key>/v<n> must already be present in the local repository. It needs jq.
#
# An issue key is capital letters and digits, a hyphen and a number, such as ROA-12.
#
# It fails when the pull request:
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
#   - changes the scripts, dependencies, devDependencies or peerDependencies of package.json
#   - comes from a branch under issue/ whose name does not start with an issue key and a slug
#   - leaves test/acceptance/<issue-key>/ different from the newest tag tests/<issue-key>/v<n>,
#     for the issue key in the branch name issue/<issue-key>-<slug> and for every other
#     acceptance directory the pull request touches
#   - changes an acceptance directory for which no tests/<issue-key>/v<n> tag exists
#   - deletes or renames a test file
#   - marks a test as skipped, focused, pending or expected to fail. test-markers.sh in this
#     folder holds the text checks.
#   - adds, changes or deletes anything under features/, a feature or step file (*.feature,
#     *.feature.md, *.steps.*) outside test/acceptance/<issue-key>/ for the issue key in the
#     branch name, a path through a folder named node_modules, or a script file other than .ts
#     under nodes/ or credentials/. test-paths.sh in this folder holds these path checks.
# pr-guard-test.sh tests the text checks and the path checks.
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

# The issue key from a branch named issue/<issue-key>-<slug>, or empty.
branch_key=''
if [[ "$branch" =~ ^issue/([A-Z][A-Z0-9]*-[0-9]+)-[A-Za-z0-9] ]]; then
	branch_key=${BASH_REMATCH[1]}
fi

# Test files: everything under features/ and everything under test/ except recorded responses.
is_test_file() {
	case "$1" in
		test/fixtures/*) return 1 ;;
		test/* | features/*) return 0 ;;
		*) return 1 ;;
	esac
}

# Tree id of a directory at a commit or tag, or "none" when the directory does not exist.
tree_id() {
	git rev-parse --verify --quiet "$1:$2" || echo none
}

# The package.json sections that decide what the checks run and what gets installed.
package_sections() {
	git show "$1:package.json" 2>/dev/null |
		jq -S '{scripts, dependencies, devDependencies, peerDependencies}' 2>/dev/null ||
		echo "package.json missing or not valid JSON"
}

touched_keys=()
package_json_changed=false

# --no-renames reports a rename as a deletion plus an addition, so renaming a test file counts
# as deleting it.
while IFS= read -r -d '' status && IFS= read -r -d '' path; do
	case "$path" in
		.github/* | test/support/* | test/fixtures/*)
			fail "$path: changes under .github/, test/support/ and test/fixtures/ are not accepted in pull requests." ;;
		scripts/check.sh | AGENTS.md | test/acceptance/README.md | vitest.config.mts | \
			tsconfig.json | tsconfig.typecheck.json | package-lock.json | \
			docs/specification.md | docs/requirements.md)
			fail "$path: this file is protected and is not changed in pull requests." ;;
		.npmrc | .nvmrc | .node-version | .tool-versions | .yarnrc* | .pnpmfile.cjs | pnpm-workspace.yaml)
			fail "$path: settings for Node.js and the package manager are not changed in pull requests." ;;
		.gitmodules | .husky/*)
			fail "$path: submodules and git hooks are not accepted in pull requests." ;;
		package.json) package_json_changed=true ;;
	esac

	# A tool may read its configuration from the folder of the file it works on, so these names
	# are rejected in every folder. The one exception is eslint.config.mjs at the top.
	if [ "$path" != "eslint.config.mjs" ]; then
		case "${path##*/}" in
			vitest.config.* | vite.config.* | vitest.workspace.* | vitest.projects.*)
				fail "$path: the test configuration is vitest.config.mts. A file of this name could be loaded in its place." ;;
			eslint.config.* | .eslintrc | .eslintrc.* | .eslintignore)
				fail "$path: the lint configuration is eslint.config.mjs. A file of this name could be loaded in its place." ;;
		esac
	fi

	# Files that coding agents and editors read as instructions or settings, in every folder.
	case "$path" in
		.claude/* | */.claude/* | .cursor/* | */.cursor/* | .codex/* | */.codex/* | .vscode/* | */.vscode/* | .devcontainer/* | */.devcontainer/*)
			fail "$path: settings for coding agents and editors are not accepted in pull requests." ;;
	esac
	case "${path##*/}" in
		AGENTS.md | AGENTS.override.md | CLAUDE.md | CLAUDE.local.md | GEMINI.md | .cursorrules | .mcp.json | .clinerules | .windsurfrules | copilot-instructions.md)
			fail "$path: instructions and settings for coding agents are not changed in pull requests." ;;
	esac

	# The compiler settings and the package manifest live at the top and nowhere else.
	case "$path" in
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
		case "$path" in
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
done < <(git diff --no-renames --name-status -z "$merge_base" "$head_sha")

if [ "$package_json_changed" = true ] &&
	[ "$(package_sections "$merge_base")" != "$(package_sections "$head_sha")" ]; then
	fail "package.json: the scripts, dependencies, devDependencies or peerDependencies sections are protected and are not changed in pull requests."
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

	# Exact match on tests/<key>/v<n>, so ROA-1 never picks up a tag of ROA-12.
	newest_tag=$(git tag --list "tests/$key/v*" --sort=-version:refname |
		grep -xE "tests/${key//./\\.}/v[0-9]+" | head -n 1 || true)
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
