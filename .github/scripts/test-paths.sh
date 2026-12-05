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
# with the agreed tests. The names and extensions that are refused are compared in lower case, so
# that a name in capitals cannot pass for another file on a system that ignores letter case. Two
# comparisons are exact instead: the own directory test/acceptance/<issue-key>/, and the
# extensions accepted under nodes/ and credentials/. So test/acceptance/roa-12/x.steps.mts and
# nodes/x.TS are refused.
path_problem() {
	local path=$1 key=$2
	local name=${path##*/}
	local lower=${path,,}
	local lower_name=${name,,}

	# npm fills node_modules/ from package-lock.json, and Vitest loads a file in a folder of that
	# name as an installed package.
	case "/$lower/" in
		*/node_modules/*)
			echo "a path through a folder named node_modules is not accepted in pull requests."
			return
			;;
	esac

	# npm ci installs from npm-shrinkwrap.json in place of package-lock.json, and package.json can
	# point a dependency at an archive in the repository.
	case "$lower_name" in
		npm-shrinkwrap.json)
			echo "npm-shrinkwrap.json is not accepted in pull requests. Dependencies are installed from package-lock.json."
			return
			;;
		*.tgz | *.tar | *.tar.*)
			echo "a package archive (.tgz or .tar) is not accepted in pull requests."
			return
			;;
	esac

	# Every step file is loaded for every feature file. Step files and feature files are therefore
	# added, changed or deleted only in the directory of the issue under test/acceptance/, where
	# they must match the agreed tests.
	case "$lower" in
		features/*)
			echo "files under features/ are not changed in pull requests. Feature files and step definitions live only in the directory of the issue under test/acceptance/."
			return
			;;
		test/acceptance/*)
			if [[ "$path" != test/acceptance/* ]]; then
				echo "the folder test/acceptance/ is written in lower case."
				return
			fi
			;;
	esac
	if [ -z "$key" ] || [[ "$path" != "test/acceptance/$key/"* ]]; then
		case "$lower_name" in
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

	# Lint checks the .ts files of the node and the credentials. Only those and the data and image
	# files listed here are accepted there, with the extension in lower case. Every other file is
	# refused, .mjs, .node and .wasm included.
	case "$lower" in
		nodes/* | credentials/*)
			case "$name" in
				*.ts | *.json | *.svg | *.png) ;;
				*) echo "under nodes/ and credentials/ only .ts, .json, .svg and .png files are accepted. The code there is written in .ts files, which lint checks." ;;
			esac
			;;
	esac
}
