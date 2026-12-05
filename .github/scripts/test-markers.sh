#!/usr/bin/env bash
# Text checks. pr-guard.sh sources this file and runs the checks on the test files a pull request
# adds or changes, as they are at the head of the pull request, and pr-guard-test.sh runs them
# against sample texts, called in the same way.
#
#   feature_has_marker <text>   for the text of a .feature file
#   code_has_marker <text>      for the text of a .ts, .mts, .js, .mjs, .cts or .cjs test file
#
# Both return 0 when the text holds a marker, or when grep fails, and 1 when it holds none. The
# code under nodes/ and credentials/ is not read here. test/support/node-imports.test.mts reads it
# with the TypeScript compiler in every test run.

# grep with the arguments given. Returns 0 when it finds a match or fails, and 1 only when it
# finds none, so that a failing grep never lets a marker through.
_grep_found() {
	local status=0
	grep "$@" || status=$?
	[ "$status" -ne 1 ]
}

# A scenario tag that skips, focuses or postpones a scenario, expects it to fail, or lets it carry
# on after a failed step.
feature_has_marker() {
	_grep_found -qE '(^|[[:space:]])@(skip|only|todo|wip|fails|failing|should-fail|soft|softfail)([[:space:]]|$)' <<<"$1"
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

	if _grep_found -qE "\\.${any_object}([^A-Za-z0-9_\$]|\$)|[]A-Za-z0-9_\$)][[:space:]]*\\[[[:space:]]*${quote}${any_object}${quote}[[:space:]]*]" <<<"$text"; then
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

	if _grep_found -qE "(^|[^A-Za-z0-9_\$])($names)$link*$only" <<<"$text"; then
		return 0
	fi
	_grep_found -qE '(^|[^A-Za-z0-9_$.])(xit|xtest|xdescribe|fit|fdescribe)[[:space:]]*\(' <<<"$text"
}
