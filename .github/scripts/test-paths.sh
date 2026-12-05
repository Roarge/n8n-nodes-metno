#!/usr/bin/env bash
# Path checks for the files a pull request adds, changes or deletes. pr-guard.sh sources this file
# and runs the check for every path in the pull request, and pr-guard-test.sh runs it against
# sample paths. A rename counts as a deletion of the old path and an addition of the new one.
#
#   path_problem <path> <issue-key>
#
# Prints why a pull request for the issue <issue-key> may not add, change or delete <path>, or
# nothing when these checks allow it. <issue-key> is empty when the branch name gives none. The
# files in test/acceptance/<issue-key>/ are allowed here, and pr-guard.sh compares that directory
# with the agreed tests.
path_problem() {
	local path=$1 key=$2

	# npm fills node_modules/ from package-lock.json, and Vitest loads a file in a folder of that
	# name as an installed package.
	case "/$path/" in
		*/node_modules/*)
			echo "a path through a folder named node_modules is not accepted in pull requests."
			return
			;;
	esac

	# Every step file is loaded for every feature file, so a step file anywhere could take over a
	# step of the agreed tests. Step definitions and feature files therefore live only in the
	# directory of the issue under test/acceptance/, where they must match the agreed tests.
	case "$path" in
		features/*)
			echo "files under features/ are not changed in pull requests. Feature files and step definitions live only in the directory of the issue under test/acceptance/."
			return
			;;
	esac
	if [ -z "$key" ] || [[ "$path" != "test/acceptance/$key/"* ]]; then
		case "${path##*/}" in
			*.feature | *.feature.md | *.steps.*)
				if [ -n "$key" ]; then
					echo "a feature or step file outside test/acceptance/$key/ is not changed in a pull request for $key."
				else
					echo "a feature or step file is changed only in the directory of the issue under test/acceptance/, and this branch name gives no issue key."
				fi
				return
				;;
		esac
	fi

	# Lint checks the .ts files of the node and the credentials, and refuses imports such as
	# vitest or quickpickle there. A script file of another kind would run in the tests unchecked.
	case "$path" in
		nodes/* | credentials/*)
			case "${path##*/}" in
				*.mts | *.cts | *.js | *.mjs | *.cjs | *.jsx | *.tsx)
					echo "the code under nodes/ and credentials/ is written in .ts files, which lint checks."
					;;
			esac
			;;
	esac
}
