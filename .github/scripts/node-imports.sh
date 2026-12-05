#!/usr/bin/env bash
# Checks the imports of the code under nodes/ and credentials/ at a commit of a pull request.
#
# Usage: node-imports.sh <head-sha>
#
# The check is test/support/node-imports.mts, run through test/support/node-imports-cli.mts from
# the checkout that holds this script, with the TypeScript installed there. guard.yml runs this
# script from the base branch, after installing the base branch's development dependencies from its
# package-lock.json with install scripts disabled. The test run of every change runs the same check
# over its own tree.
#
# The files are read from git objects and written to a temporary folder as data: the regular files
# under nodes/ and credentials/, and package.json, whose dependencies and peerDependencies give the
# packages the code may import. Nothing of the pull request is installed, built, imported or run. A
# symbolic link, a gitlink or a path with an empty, . or .. part in those places is refused and not
# written.
#
# Prints an ::error:: line for each problem, with the file, the line and the module name, and exits
# with 1 when there is one. When the checkout has no node-imports-cli.mts, as on a base branch from
# before the check, it prints a notice and exits with 0. Names from the pull request are printed
# only on one line each: fail below replaces line breaks, node-imports-cli.mts escapes control
# characters, and messages of other commands that would quote a name are replaced by fixed text.
set -euo pipefail

if [ "$#" -ne 1 ]; then
	echo "Usage: $0 <head-sha>" >&2
	exit 2
fi
head_sha=$1

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
check=$root/test/support/node-imports-cli.mts
if [ ! -f "$check" ]; then
	echo "::notice::This branch has no test/support/node-imports-cli.mts, so the imports of the code under nodes/ and credentials/ are not checked here. The test run of the pull request checks them."
	exit 0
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

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/tree"

# Each entry is "<mode> <type> <id>", a tab and the path. The list is read into a file first, so
# that a failing git command stops this script.
git ls-tree -r -z --full-tree "$head_sha" -- nodes credentials package.json >"$work/entries"
while IFS= read -r -d '' entry; do
	path=${entry#*$'\t'}
	read -r mode _ id <<<"${entry%%$'\t'*}"
	case "/$path/" in
		*//* | */./* | */../*)
			fail "$path: a path with an empty, . or .. part is not read by the import check."
			continue
			;;
	esac
	case "$mode" in
		100644 | 100755) ;;
		120000)
			fail "$path: a symbolic link is not read by the import check."
			continue
			;;
		*)
			fail "$path: an entry of mode $mode, such as a gitlink, is not read by the import check."
			continue
			;;
	esac
	# The messages of mkdir and of the shell would quote the path, line breaks included, so they are
	# not shown, and a fixed message stands for them.
	if ! {
		case "$path" in
			*/*) mkdir -p "$work/tree/${path%/*}" ;;
		esac
		git cat-file blob "$id" >"$work/tree/$path"
	} 2>/dev/null; then
		fail "$path: the file could not be written to the temporary folder."
	fi
done <"$work/entries"

status=0
node --disable-warning=ExperimentalWarning "$check" "$work/tree" >"$work/problems" || status=$?
while IFS= read -r line || [ -n "$line" ]; do
	fail "$line"
done <"$work/problems"
case "$status" in
	0) ;;
	1)
		if [ ! -s "$work/problems" ]; then
			fail "the import check stopped with exit code 1 and named no problem. Its messages are above."
		fi
		;;
	*) fail "the import check did not run to the end (exit code $status). Its messages are above." ;;
esac

if [ "$failures" -gt 0 ]; then
	echo "$failures problem(s) in the imports of the code under nodes/ and credentials/."
	exit 1
fi
echo "The imports of the code under nodes/ and credentials/ are accepted."
