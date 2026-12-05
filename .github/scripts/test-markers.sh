#!/usr/bin/env bash
# Text checks. pr-guard.sh sources this file and runs the checks on the files a pull request adds
# or changes, as they are at the head of the pull request, and pr-guard-test.sh runs them against
# sample texts.
#
#   feature_has_marker <text>        for the text of a .feature file
#   code_has_marker <text>           for the text of a .ts, .mts, .js, .mjs, .cts or .cjs test file
#   code_has_dynamic_import <text>   for the text of a .ts file under nodes/ or credentials/
#   code_has_require <text>          for the text of a .ts file under nodes/ or credentials/
#   code_has_unicode_escape <text>   for the text of a .ts file under nodes/ or credentials/
#   code_outside_imports <path> <text>   for the text of the .ts file <path> under nodes/ or
#                                        credentials/
#
# The first five return 0 when the text holds what they look for and 1 when it does not. The
# last prints what it finds.

# A scenario tag that skips, focuses or postpones a scenario, expects it to fail, or lets it carry
# on after a failed step.
feature_has_marker() {
	grep -qE '(^|[[:space:]])@(skip|only|todo|wip|fails|failing|should-fail|soft|softfail)([[:space:]]|$)' <<<"$1"
}

# Names bound in the text to one of the names given as a pattern such as 'it|test': "it as spec"
# in an import or export list, and declarations such as "const spec = it" or
# "const fixtureTest = test.extend({ ... })". Prints one name a line.
_bound_names() {
	local text=$1 names=$2
	{
		grep -oE "(^|[^A-Za-z0-9_\$])($names)[[:space:]]+as[[:space:]]+[A-Za-z_\$][A-Za-z0-9_\$]*" <<<"$text" |
			sed -E 's/.*[[:space:]]as[[:space:]]+//' || true
		grep -oE "(^|[^A-Za-z0-9_\$])(const|let|var)[[:space:]]+[A-Za-z_\$][A-Za-z0-9_\$]*[[:space:]]*(:[^=;]*)?=[[:space:]]*($names)([^A-Za-z0-9_\$]|\$)" <<<"$text" |
			sed -E 's/.*(const|let|var)[[:space:]]+([A-Za-z_$][A-Za-z0-9_$]*).*/\2/' || true
	} | sort -u
}

# skip, todo, fails, skipIf and runIf count on any object: after a dot, as in it.skip,
# describe.sequential.skip, context.skip(), t.fails after "const t = it", or a call on a test
# function that a helper returns, and as a quoted name in brackets after an object, as in
# it['skip']. A helper method of one of these names is refused too.
#
# only counts on one of Vitest's test functions (it, test, describe, suite, bench) or a name the
# same file binds to one of them, directly or after other modifiers: it.only, it.concurrent.only,
# it['only'] and spec.only after "import { it as spec }". A helper method named only, as in
# parameters.only('Forecast Type'), is accepted here. vitest.config.mts sets allowOnly to false,
# so the run fails on any focused test.
#
# The Jasmine names xit, xtest, xdescribe, fit and fdescribe count wherever they are called.
code_has_marker() {
	local text names previous name
	# Lines are joined, so that a chain or an import list split over several lines is read whole.
	text=$(tr '\r\n' '  ' <<<"$1")

	local identifier='[A-Za-z_$][A-Za-z0-9_$]*'
	local quote="['\"\`]"
	local any_object='(skip|todo|fails|skipIf|runIf)'

	if grep -qE "\\.${any_object}([^A-Za-z0-9_\$]|\$)|[]A-Za-z0-9_\$)][[:space:]]*\\[[[:space:]]*${quote}${any_object}${quote}[[:space:]]*]" <<<"$text"; then
		return 0
	fi

	names='it|test|describe|suite|bench'
	previous=''
	# Repeated until no new name turns up, so that an alias of an alias is found as well.
	while [ "$names" != "$previous" ]; do
		previous=$names
		while IFS= read -r name; do
			[ -n "$name" ] || continue
			name=${name//\$/\\\$}
			case "|$names|" in
				*"|$name|"*) ;;
				*) names="$names|$name" ;;
			esac
		done < <(_bound_names "$text" "$names")
	done

	# A modifier between the test function and only, such as .concurrent or ['sequential'].
	local link="([[:space:]]*\\??\\.${identifier}|[[:space:]]*\\[[[:space:]]*${quote}${identifier}${quote}[[:space:]]*])"
	local only="([[:space:]]*\\??\\.only([^A-Za-z0-9_\$]|\$)|[[:space:]]*\\[[[:space:]]*${quote}only${quote})"

	if grep -qE "(^|[^A-Za-z0-9_\$])($names)$link*$only" <<<"$text"; then
		return 0
	fi
	grep -qE '(^|[^A-Za-z0-9_$.])(xit|xtest|xdescribe|fit|fdescribe)[[:space:]]*\(' <<<"$text"
}

# The checks on the code under nodes/ and credentials/ read the text with each line break (line
# feed, carriage return, and the line and paragraph separators U+2028 and U+2029) turned into the
# byte 001, so that a line comment ends where TypeScript ends it. Between two words of a statement
# they allow anything other than a printable character (spaces, line breaks and every byte of a
# non-ASCII character such as a no-break space), block comments and line comments.
_eol=$'\001'
_gap="([^!-~]|/\\*([^*]|\\*+[^*/])*\\*+/|//[^${_eol}]*${_eol})*"

# The text <text> on one line, with every line break turned into the byte 001.
_one_line() {
	local text=${1//$'\xe2\x80\xa8'/${_eol}}
	text=${text//$'\xe2\x80\xa9'/${_eol}}
	tr '\r\n' '\001\001' <<<"$text"
}

# A dynamic import: the word import followed by an opening parenthesis, with any spaces, line
# breaks and comments between them. A method named import counts as well. The code under nodes/
# and credentials/ imports with import statements only. Lint refuses there import statements of
# packages such as vitest and quickpickle, eval(...), Function(...), new Function(...), require(),
# an import of node:module and the globals process and globalThis.
code_has_dynamic_import() {
	LC_ALL=C grep -qE "(^|[^A-Za-z0-9_\$])import${_gap}\\(" <<<"$(_one_line "$1")"
}

# The name require anywhere in the text, in code, comments and strings alike, as in require('x'),
# module.require('x') or const load = require. The code under nodes/ and credentials/ imports with
# import statements only. Longer names such as required are not counted.
code_has_require() {
	LC_ALL=C grep -qE '(^|[^A-Za-z0-9_$])require([^A-Za-z0-9_$]|$)' <<<"$1"
}

# A \u escape anywhere in the text, in names and strings alike. A name may be written with such
# escapes, as in require, so the code under nodes/ and credentials/ writes every character
# as itself.
code_has_unicode_escape() {
	grep -qF '\u' <<<"$1"
}

# The path <path> with its . and .. parts worked out, or ../ when it climbs above the top folder.
_normal_path() {
	local part
	local -a parts kept=()
	IFS=/ read -ra parts <<<"$1"
	for part in "${parts[@]}"; do
		case "$part" in
			'' | .) ;;
			..)
				if [ "${#kept[@]}" -eq 0 ]; then
					echo '../'
					return
				fi
				unset 'kept[-1]'
				;;
			*) kept+=("$part") ;;
		esac
	done
	local IFS=/
	echo "${kept[*]}"
}

# The module names in the import and export statements of <text>, the text of the file <path>
# under nodes/ or credentials/, that this check refuses. Prints one a line, with line breaks shown
# as spaces. The check finds a name as a string in single or double quotes right after the word
# import or from, with only spaces, line breaks and comments between them, which is where
# TypeScript reads a module name. A name in single quotes ends at the next single quote, and a
# name in double quotes at the next double quote. A name is accepted only when it is made of
# letters, digits and the characters @ . _ / and -. A relative name must also lead, once ./ and
# ../ are worked out over the whole name, to a file under nodes/ or credentials/ or to package.json
# at the top, and an absolute path is refused. Package names are left to the lint rule
# @n8n/community-nodes/no-restricted-imports.
code_outside_imports() {
	local path=$1 text name target
	text=$(_one_line "$2")
	while IFS= read -r name; do
		if [[ ! "$name" =~ ^[A-Za-z0-9@._/-]+$ ]]; then
			echo "${name//${_eol}/ }"
			continue
		fi
		case "$name" in
			./* | ../* | . | ..)
				target=$(_normal_path "${path%/*}/$name")
				case "$target" in
					nodes | nodes/* | credentials | credentials/* | package.json) ;;
					*) echo "$name" ;;
				esac
				;;
			/*) echo "$name" ;;
		esac
	done < <(
		LC_ALL=C grep -oE "(^|[^A-Za-z0-9_\$.])(from|import)${_gap}'[^']*'" <<<"$text" |
			sed -E "s/^.*'([^']*)'\$/\\1/"
		LC_ALL=C grep -oE "(^|[^A-Za-z0-9_\$.])(from|import)${_gap}\"[^\"]*\"" <<<"$text" |
			sed -E 's/^.*"([^"]*)"$/\1/'
	)
}
