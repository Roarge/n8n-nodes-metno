#!/usr/bin/env bash
# Tests pr-guard.sh and node-imports.sh. The text checks (test-markers.sh) run against sample
# texts, the path checks (test-paths.sh) against sample paths, and pr-guard.sh and node-imports.sh
# themselves against commits of a temporary repository that this script builds and removes. Each
# sample must be refused or accepted as given. Exits with 1 when any sample gets the other answer.
# ci.yml runs it on every push and pull request, after scripts/check.sh. It needs git, jq and
# Node.js, and the dependencies from package-lock.json installed in this checkout, because
# node-imports.sh runs the import check of this checkout with the TypeScript installed here.
#
# Usage: pr-guard-test.sh
set -euo pipefail

# shellcheck source=test-markers.sh
source "$(dirname "${BASH_SOURCE[0]}")/test-markers.sh"
# shellcheck source=test-paths.sh
source "$(dirname "${BASH_SOURCE[0]}")/test-paths.sh"

wrong=0
total=0

# Each helper below calls a check in the form pr-guard.sh uses, under the same shell options
# (set -euo pipefail), so that a sample cannot pass where the guard would miss: the marker checks
# as the condition of an if, and path_problem in a command substitution assigned to a variable.

# expect <refused|accepted> <code|feature> <description> <text>
expect() {
	local expected=$1 kind=$2 description=$3 text=$4 actual
	if "${kind}_has_marker" "$text"; then
		actual=refused
	else
		actual=accepted
	fi
	total=$((total + 1))
	if [ "$actual" = "$expected" ]; then
		echo "ok     $expected: $description"
	else
		echo "WRONG  $actual, should be $expected: $description"
		wrong=$((wrong + 1))
	fi
}

# expect_path <refused|accepted> <description> <path> <issue-key>
expect_path() {
	local expected=$1 description=$2 path=$3 key=$4 actual=accepted problem
	problem=$(path_problem "$path" "$key")
	if [ -n "$problem" ]; then
		actual=refused
	fi
	total=$((total + 1))
	if [ "$actual" = "$expected" ]; then
		echo "ok     $expected: $description"
	else
		echo "WRONG  $actual, should be $expected: $description"
		wrong=$((wrong + 1))
	fi
}

# Markers on Vitest's test functions.
expect refused code 'it.only' "it.only('runs alone', () => {});"
expect refused code 'test.only' "test.only('runs alone', () => {});"
expect refused code 'describe.only' "describe.only('group', () => {});"
expect refused code 'suite.only' "suite.only('group', () => {});"
expect refused code 'it.skip' "it.skip('is skipped', () => {});"
expect refused code 'describe.skip' "describe.skip('group', () => {});"
expect refused code 'test.todo' "test.todo('later');"
expect refused code 'it.fails' "it.fails('is expected to fail', () => {});"
expect refused code 'test.skipIf' "test.skipIf(process.platform === 'win32')('runs elsewhere', () => {});"
expect refused code 'test.runIf' "test.runIf(process.env.CI)('runs in CI only', () => {});"
expect refused code 'describe.skipIf' "describe.skipIf(true)('group', () => {});"

# Markers after other modifiers.
expect refused code 'it.concurrent.only' "it.concurrent.only('runs alone', async () => {});"
expect refused code 'describe.sequential.skip' "describe.sequential.skip('group', () => {});"
expect refused code 'test.concurrent.skipIf' "test.concurrent.skipIf(true)('x', async () => {});"
expect refused code 'test.only.each' "test.only.each([1, 2])('case %i', () => {});"
expect refused code 'chain over two lines' $'it\n\t.only(\'runs alone\', () => {});'
expect refused code 'bracket access it["only"]' "it['only']('runs alone', () => {});"
expect refused code 'optional call it?.skip' "it?.skip('x', () => {});"
expect refused code 'namespace import vitest.it.only' $'import * as vitest from \'vitest\';\nvitest.it.only(\'x\', () => {});'
expect refused code 'a marker named without a call' 'const run = it.only;'

# Names bound to a test function in the same file.
expect refused code 'aliased import, spec.only' $'import { it as spec } from \'vitest\';\nspec.only(\'x\', () => {});'
expect refused code 'aliased import over several lines, group.only' $'import {\n\tdescribe as group,\n\texpect,\n} from \'vitest\';\ngroup.only(\'x\', () => {});'
expect refused code 'test.extend fixture, fixtureTest.only' $'const fixtureTest = test.extend({ data: 1 });\nfixtureTest.only(\'x\', () => {});'
expect refused code 'typed alias, spec.only' $'const spec: typeof it = it;\nspec.only(\'x\');'
expect refused code 'alias of an alias, b.only' $'const a = it;\nlet b = a;\nb.only(\'x\', () => {});'
expect refused code 'name with a dollar sign' $'import { test as $test } from \'vitest\';\n$test.only(\'x\', () => {});'

# skip, todo, fails, skipIf and runIf on any object.
expect refused code 'alias, t.fails' $'const t = it;\nt.fails(\'x\', () => {});'
expect refused code 'aliased import, group.skip' $'import { describe as group } from \'vitest\';\ngroup.skip(\'x\', () => {});'
expect refused code 'a test function a helper returns, makeTest().skip' "makeTest().skip('x', () => {});"
expect refused code 'a test function a helper returns, makeTest().todo' "makeTest().todo('x');"
expect refused code 'runIf on a helper' "conditional.runIf(true)('x', () => {});"
expect refused code 'skip on a helper object' 'reader.skip(2);'
expect refused code 'todo on a helper object' 'list.todo();'
expect refused code 'fails on a helper object' 'check.fails();'
expect refused code 'bracket access on any object' "helper['skipIf'](true)('x', () => {});"
expect refused code 'context.skip in a test' "it('x', (context) => { context.skip(); });"
expect refused code 'world.context.skip in a step' "Given('a step', (world) => { world.context.skip(); });"
expect refused code 'ctx.skip' "test('x', (ctx) => ctx.skip());"

# Jasmine names.
expect refused code 'xit' "xit('is skipped', () => {});"
expect refused code 'xtest' "xtest('is skipped', () => {});"
expect refused code 'xdescribe' "xdescribe('group', () => {});"
expect refused code 'fit' "fit('runs alone', () => {});"
expect refused code 'fdescribe' "fdescribe('group', () => {});"

# The same words elsewhere, such as a helper method named only. vitest.config.mts sets allowOnly
# to false, so the run fails on any focused test.
expect accepted code 'helper call parameters.only' "const forecastType = parameters.only('Forecast Type');"
expect accepted code 'helper method only defined in a class' $'class ShownParameters {\n\tonly(displayName: string): NodeProperty {\n\t\treturn this.shown(displayName)[0];\n\t}\n}'
expect accepted code 'helper call this.only' 'const property = this.only(displayName);'
expect accepted code 'plain tests' $'import { describe, expect, it } from \'vitest\';\ndescribe(\'group\', () => {\n\tit(\'works\', () => {\n\t\texpect(1).toBe(1);\n\t});\n});'
expect accepted code 'names ending in it or test' 'submit.only(); latest.only(); split.only();'
expect accepted code 'longer marker names' 'test.skipIfMissing(); it.onlyOnce(); list.todos();'
expect accepted code 'a quoted marker name in a list' "const tags = ['skip', 'only'];"
expect accepted code 'words ending in fit' 'const benefit = profit(3);'
expect accepted code 'the agreed ROA-20 helper' $'import { optionsOf, textForecastParameters } from \'./parameters.mts\';\nit(\'offers five types\', async () => {\n\tconst parameters = await textForecastParameters();\n\tconst forecastType = parameters.only(\'Forecast Type\');\n});'

# Scenario tags.
for tag in skip only todo wip fails failing should-fail soft softfail; do
	expect refused feature "tag @$tag" $'Feature: F\n\n  @'"$tag"$'\n  Scenario: S\n    Given a step'
done
expect refused feature 'tag among others' $'Feature: F\n  @slow @only @api\n  Scenario: S'
expect accepted feature 'other tags' $'Feature: F\n  @slow @api\n  Scenario: S\n    Given a step'
expect accepted feature 'an address with @' $'Feature: F\n  Scenario: S\n    Given the Contact is "drift@skip.no"'
expect accepted feature 'a longer tag name' $'Feature: F\n  @skipped-by-nobody\n  Scenario: S'

# Feature and step files outside the issue's own directory.
for file in request-and-output-counts text-forecast-answers text-forecast-items; do
	expect_path refused "ROA-20 pull request adding features/steps/$file.steps.mts" "features/steps/$file.steps.mts" ROA-20
done
expect_path refused 'a change to features/steps/contact.steps.mts' features/steps/contact.steps.mts ROA-20
expect_path refused 'a change to features/contact.feature' features/contact.feature ROA-20
expect_path refused 'any file under features/' features/README.md ROA-20
expect_path refused 'ROA-20 pull request touching test/acceptance/ROA-18/x.steps.mts' test/acceptance/ROA-18/x.steps.mts ROA-20
expect_path refused 'ROA-20 pull request touching test/acceptance/ROA-18/sun-moon.feature' test/acceptance/ROA-18/sun-moon.feature ROA-20
expect_path refused 'a feature file directly in test/acceptance/' test/acceptance/extra.feature ROA-20
expect_path refused 'a step file elsewhere under test/' test/helpers/extra.steps.mts ROA-20
expect_path refused 'a step file with another extension' test/helpers/extra.steps.js ROA-20
expect_path refused 'a Markdown feature file' docs/forecast.feature.md ROA-20
expect_path refused 'a step file in an acceptance directory, from a branch without an issue key' test/acceptance/ROA-20/text-forecast.steps.mts ''
expect_path refused 'a key that is a prefix of another, ROA-2 and test/acceptance/ROA-20/' test/acceptance/ROA-20/text-forecast.steps.mts ROA-2

# A rename is a deletion and an addition. Deleting the step file is refused, whatever the new name.
expect_path refused 'rename of a step file under features/, the old path' features/steps/contact.steps.mts ROA-20
expect_path refused 'rename of a step file under features/, the new path' features/steps/contact.steps.cjs ROA-20
expect_path refused 'rename of a step file of another issue, the old path' test/acceptance/ROA-18/sun-moon.steps.mts ROA-20

# Paths through a folder named node_modules, and script files that lint does not check.
expect_path refused 'node_modules at the top' node_modules/quickpickle/dist/index.esm.js ROA-20
expect_path refused 'node_modules in the own directory' test/acceptance/ROA-20/node_modules/helper/index.js ROA-20
expect_path refused 'a .mts file under nodes/' nodes/MetNorwayWeather/helper.mts ROA-20
expect_path refused 'a .js file under nodes/' nodes/MetNorwayWeather/helper.js ROA-20
expect_path refused 'a .mjs file under credentials/' credentials/helper.mjs ROA-20
expect_path refused 'a native addon under nodes/' nodes/MetNorwayWeather/addon.node ROA-20
expect_path refused 'a WebAssembly module under nodes/' nodes/MetNorwayWeather/module.wasm ROA-20
expect_path refused 'a file without an extension under credentials/' credentials/helper ROA-20

# Names in another letter case.
expect_path refused 'Features/steps/' Features/steps/x.mts ROA-20
expect_path refused 'a step file name in capitals' test/acceptance/X.STEPS.MTS ROA-20
expect_path refused 'a feature file name in capitals' docs/x.FEATURE ROA-20
expect_path refused 'Node_Modules/' Node_Modules/quickpickle/index.js ROA-20
expect_path refused 'credentials/helper.MJS' credentials/helper.MJS ROA-20
expect_path refused 'nodes/X/helper.Mjs' nodes/X/helper.Mjs ROA-20
expect_path refused 'credentials/x.MTS' credentials/x.MTS ROA-20
expect_path refused 'nodes/X/x.TS' nodes/X/x.TS ROA-20
expect_path refused 'Nodes/X/helper.mjs' Nodes/X/helper.mjs ROA-20
expect_path refused 'the own acceptance directory in lower case' test/acceptance/roa-20/x.steps.mts ROA-20
expect_path refused 'Test/acceptance/ for test/acceptance/' Test/acceptance/ROA-20/x.mts ROA-20

# Files npm could install a package from.
expect_path refused 'npm-shrinkwrap.json at the top' npm-shrinkwrap.json ROA-20
expect_path refused 'npm-shrinkwrap.json in a folder' vendor/npm-shrinkwrap.json ROA-20
expect_path refused 'npm-shrinkwrap.json in capitals' NPM-Shrinkwrap.json ROA-20
expect_path refused 'a .tgz archive' vendor/quickpickle-1.11.2.tgz ROA-20
expect_path refused 'a .tar.gz archive' vendor/quickpickle.tar.gz ROA-20
expect_path refused 'a .TAR archive' vendor/quickpickle.TAR ROA-20

# Paths a pull request for an issue may touch. The files of the own directory must still match
# the agreed tests, which pr-guard.sh checks against the tag.
expect_path accepted 'a step file in the own directory' test/acceptance/ROA-20/text-forecast.steps.mts ROA-20
expect_path accepted 'a feature file in the own directory' test/acceptance/ROA-20/text-forecast.feature ROA-20
expect_path accepted 'the node' nodes/MetNorwayWeather/MetNorwayWeather.node.ts ROA-20
expect_path accepted 'a new module of the node' nodes/MetNorwayWeather/textForecast.ts ROA-20
expect_path accepted 'the icon of the node' nodes/MetNorwayWeather/metNorwayWeather.svg ROA-20
expect_path accepted 'the credentials' credentials/MetNorwayWeatherApi.credentials.ts ROA-20
expect_path accepted 'a unit test' test/text-forecast.test.mts ROA-20
expect_path accepted 'a unit test in a subfolder' test/nodes/MetNorwayWeather/source.test.mts ROA-20
expect_path accepted 'a helper module under test/ with no step file name' test/helpers/extra.mts ROA-20
expect_path accepted 'a decision record' docs/decisions/ROA-20.md ROA-20
expect_path accepted 'a document whose name holds the word steps' docs/next-steps.md ROA-20
expect_path accepted 'the changelog' CHANGELOG.md ROA-20
expect_path accepted 'a codex file of the node' nodes/MetNorwayWeather/MetNorwayWeather.node.json ROA-20
expect_path accepted 'a .png icon of the node' nodes/MetNorwayWeather/metNorwayWeather.png ROA-20
expect_path accepted 'a name holding .tar inside a word' docs/notes.tarot.md ROA-20

# A grep that fails, here on a pattern it cannot read, counts as a marker.
total=$((total + 1))
if _grep_found -qE '(' <<<'it.only' 2>/dev/null; then
	echo "ok     refused: a grep that fails"
else
	echo "WRONG  accepted, should be refused: a grep that fails"
	wrong=$((wrong + 1))
fi

# End to end: pr-guard.sh on commits of a temporary repository, with the tag tests/ZZ-1/v1 on the
# base. No network is needed, and the repository is removed when the script ends. Settings of the
# machine are not read, and the commit identity is set in the temporary repository only.
guard="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/pr-guard.sh"
imports="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/node-imports.sh"
if [ ! -f "$(dirname "$imports")/../../node_modules/typescript/package.json" ]; then
	echo "node-imports.sh needs the dependencies from package-lock.json installed in this checkout. Run npm ci first." >&2
	exit 2
fi
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
repo=$sandbox/repo
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git init -q "$repo"
git -C "$repo" config user.name 'Guard test'
git -C "$repo" config user.email 'guard-test@example.invalid'

# expect_imports <script> <passed|refused> <description> <head> [<text the output must hold>...]
# runs node-imports.sh, or the copy of it given, on the head commit.
expect_imports() {
	local script=$1 expected=$2 description=$3 head=$4 output status actual text
	shift 4
	output=$(cd "$repo" && bash "$script" "$head" 2>&1) && status=0 || status=$?
	case "$status" in
		0) actual=passed ;;
		1) actual=refused ;;
		*) actual="stopped with exit code $status" ;;
	esac
	for text in "$@"; do
		case "$text" in
			'!'*)
				# A text starting with ! must not start any line of the output.
				if grep -q -- "^${text#!}" <<<"$output"; then
					actual="$actual, with a line starting \"${text#!}\""
				fi
				;;
			*)
				if ! grep -qF -- "$text" <<<"$output"; then
					actual="$actual, without \"$text\""
				fi
				;;
		esac
	done
	total=$((total + 1))
	if [ "$actual" = "$expected" ]; then
		echo "ok     $expected: node-imports.sh, $description"
	else
		echo "WRONG  $actual, should be $expected: node-imports.sh, $description"
		grep -E '^::(error|notice)::' <<<"$output" | sed 's/^/         /' || true
		wrong=$((wrong + 1))
	fi
}

# put <path> <content>
put() {
	mkdir -p "$(dirname "$repo/$1")"
	printf '%s\n' "$2" >"$repo/$1"
}

# commit <message>: commits every change in the work tree and prints the commit id.
commit() {
	git -C "$repo" add -A
	git -C "$repo" commit -q -m "$1"
	git -C "$repo" rev-parse HEAD
}

# expect_guard <passed|refused> <description> <head> [<text the output must hold>...]
expect_guard() {
	local expected=$1 description=$2 head=$3 output status actual text
	shift 3
	output=$(cd "$repo" && bash "$guard" "$base" "$head" issue/ZZ-1-sample 2>&1) && status=0 || status=$?
	case "$status" in
		0) actual=passed ;;
		1) actual=refused ;;
		*) actual="stopped with exit code $status" ;;
	esac
	for text in "$@"; do
		if ! grep -qF -- "$text" <<<"$output"; then
			actual="$actual, without \"$text\""
		fi
	done
	total=$((total + 1))
	if [ "$actual" = "$expected" ]; then
		echo "ok     $expected: $description"
	else
		echo "WRONG  $actual, should be $expected: $description"
		grep -E '^::error::|^fatal:' <<<"$output" | sed 's/^/         /' || true
		wrong=$((wrong + 1))
	fi
}

put package.json '{ "name": "sample", "n8n": { "nodes": [] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" } }'
put credentials/Sample.credentials.ts 'export const sample = 1;'
put features/steps/contact.steps.mts "import { Given } from 'quickpickle';"
put test/acceptance/ZZ-1/sample.feature $'Feature: Sample\n  Scenario: One\n    Given a step'
put test/acceptance/ZZ-1/sample.steps.mts "import { Given } from 'quickpickle';"
base=$(commit 'Base')
git -C "$repo" tag tests/ZZ-1/v1

git -C "$repo" checkout -q --detach "$base"
put credentials/Sample.credentials.ts 'export const sample = 2;'
put test/sample.test.mts $'import { expect, it } from \'vitest\';\nit(\'works\', () => {\n\texpect(1).toBe(1);\n});'
put docs/decisions/ZZ-1.md 'A decision.'
put package.json '{ "name": "sample", "n8n": { "nodes": ["dist/x.js"] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" } }'
expect_guard passed 'a change to the credentials, a unit test, a decision record and the n8n section' "$(commit 'Clean')"

git -C "$repo" checkout -q --detach "$base"
put features/steps/extra.steps.mts "import { Given } from 'quickpickle';"
expect_guard refused 'a step file added under features/steps/' "$(commit 'Step file')" '::error::features/steps/extra.steps.mts:'

git -C "$repo" checkout -q --detach "$base"
put test/acceptance/ZZ-1/sample.steps.mts "import { Given, When } from 'quickpickle';"
expect_guard refused 'a changed file in the agreed directory' "$(commit 'Agreed file')" '::error::test/acceptance/ZZ-1: differs'

git -C "$repo" checkout -q --detach "$base"
put test/sample.test.mts $'import { expect, it } from \'vitest\';\nit.skip(\'works\', () => {\n\texpect(1).toBe(1);\n});'
expect_guard refused 'a skipped unit test' "$(commit 'Skipped test')" '::error::test/sample.test.mts:'

git -C "$repo" checkout -q --detach "$base"
put test/acceptance/ZZ-1/other.feature $'Feature: Other\n  @only\n  Scenario: One\n    Given a step'
expect_guard refused 'a focused scenario in the agreed directory' "$(commit 'Focused scenario')" '::error::test/acceptance/ZZ-1/other.feature: a scenario is tagged'

git -C "$repo" checkout -q --detach "$base"
put credentials/helper.mjs 'export const helper = 1;'
expect_guard refused 'a .mjs file under credentials/' "$(commit 'Script file')" '::error::credentials/helper.mjs:'

# pr-guard.sh does not read the code under nodes/ and credentials/. node-imports.sh checks its
# imports, here with the check and the TypeScript of this checkout. In guard.yml both come from the
# base branch.
git -C "$repo" checkout -q --detach "$base"
put lib/lift.ts "void import(['quick', 'pickle'].join(''));"
put credentials/Sample.credentials.ts $'import \'../lib/lift\';\nexport const sample = 1;'
head=$(commit 'Outside import')
expect_guard passed 'an import from credentials/ of a module outside nodes/ and credentials/' "$head"
expect_imports "$imports" refused 'an import from credentials/ of a module outside nodes/ and credentials/' "$head" \
	'::error::credentials/Sample.credentials.ts:1: ../lib/lift: a relative module name leads to a file in nodes/ or credentials/'

git -C "$repo" checkout -q --detach "$base"
expect_imports "$imports" passed 'the base, with no import' "$base" 'are accepted'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample", "n8n": { "nodes": [] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" }, "peerDependencies": { "n8n-workflow": "*" } }'
put credentials/Sample.credentials.ts $'import { sleep } from \'n8n-workflow\';\nexport const sample = sleep;'
expect_imports "$imports" passed 'an import of a package that package.json at the head lists under peerDependencies' "$(commit 'Peer import')"

git -C "$repo" checkout -q --detach "$base"
put credentials/runner.ts "export { Then } from 'quickpickle';"
put nodes/Sample/Sample.node.ts $'void import([\'quick\', \'pickle\'].join(\'\'));\n// @ts-expect-error import.meta.glob comes from Vite\nvoid import.meta.glob(\'../../lib/*.mts\', { eager: true });'
expect_imports "$imports" refused 'a development dependency, a dynamic import and import.meta.glob' "$(commit 'Loaders')" \
	'::error::credentials/runner.ts:1: quickpickle: quickpickle is not listed' \
	'::error::nodes/Sample/Sample.node.ts:1: import([' \
	'::error::nodes/Sample/Sample.node.ts:3: import.meta.glob: '

git -C "$repo" checkout -q --detach "$base"
put lib/lift.ts "export { Then } from 'quickpickle';"
ln -s ../lib/lift.ts "$repo/credentials/lift.ts"
git -C "$repo" add -A
git -C "$repo" update-index --add --cacheinfo "160000,$(printf '1%.0s' {1..40}),nodes/vendor"
git -C "$repo" commit -q -m 'Links'
expect_imports "$imports" refused 'a symbolic link and a gitlink, which are not written' "$(git -C "$repo" rev-parse HEAD)" \
	'::error::credentials/lift.ts: a symbolic link is not read' '::error::nodes/vendor: an entry of mode 160000'

git -C "$repo" checkout -q --detach "$base"
put $'credentials/a\n::warning::b.ts' "import '../lib/lift';"
expect_imports "$imports" refused 'a file name with a line break, written on one line' "$(commit 'Line break')" \
	'::error::credentials/a\u000a::warning::b.ts:1: ../lib/lift: '

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample",'
expect_imports "$imports" refused 'a package.json that is not valid JSON' "$(commit 'Broken package.json')" \
	'::error::the import check did not run to the end (exit code 2)'

git -C "$repo" checkout -q --detach "$base"
printf 'x\n::notice::from the error text\n' >"$repo/package.json"
expect_imports "$imports" refused 'a package.json whose error text would hold a line break' "$(commit 'Error text')" \
	'::error::the import check did not run to the end (exit code 2)' '!::notice::from the error text'

# A file name too long for the file system cannot be written to the temporary folder.
# The commit is made from an index of its own, as the work tree cannot hold the file.
long="credentials/$(printf 'a%.0s' {1..300})"$'\n'"::warning::long.ts"
GIT_INDEX_FILE="$sandbox/long-index" git -C "$repo" read-tree "$base"
GIT_INDEX_FILE="$sandbox/long-index" git -C "$repo" update-index --add --cacheinfo \
	"100644,$(git -C "$repo" hash-object -w --stdin <<<"import '../lib/lift';"),$long"
long_tree=$(GIT_INDEX_FILE="$sandbox/long-index" git -C "$repo" write-tree)
expect_imports "$imports" refused 'a file name that cannot be written' "$(git -C "$repo" commit-tree -p "$base" -m 'Long name' "$long_tree")" \
	'the file could not be written to the temporary folder' '!::warning::long.ts'

# A base branch from before the check has no node-imports-cli.mts next to the script.
mkdir -p "$sandbox/old/.github/scripts"
cp "$imports" "$sandbox/old/.github/scripts/node-imports.sh"
expect_imports "$sandbox/old/.github/scripts/node-imports.sh" passed 'a checkout without the check' "$head" \
	'::notice::This branch has no test/support/node-imports-cli.mts'

git -C "$repo" checkout -q --detach "$base"
ln -s ../credentials/Sample.credentials.ts "$repo/test/link.mts"
expect_guard refused 'a symbolic link' "$(commit 'Symbolic link')" '::error::test/link.mts:'

git -C "$repo" checkout -q --detach "$base"
git -C "$repo" update-index --add --cacheinfo "160000,$(printf '1%.0s' {1..40}),test/vendor"
git -C "$repo" commit -q -m 'Gitlink'
expect_guard refused 'a gitlink to a commit that does not exist' "$(git -C "$repo" rev-parse HEAD)" '::error::test/vendor:'

git -C "$repo" checkout -q --detach "$base"
put 'test/acceptance/ZZ-[0-9]/x.mts' 'export const x = 1;'
expect_guard refused 'an acceptance directory whose name is a pattern' "$(commit 'Pattern')" '::error::test/acceptance/ZZ-[0-9]: is not named'

git -C "$repo" checkout -q --detach "$base"
put Vitest.config.ts 'export default {};'
put test/Support/helper.mts 'export const helper = 1;'
put Package-Lock.json '{}'
expect_guard refused 'protected names in another letter case' "$(commit 'Letter case')" '::error::Vitest.config.ts:' '::error::test/Support/helper.mts:' '::error::Package-Lock.json:'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample", "n8n": { "nodes": [] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" }, "overrides": { "quickpickle": "file:vendor/quickpickle.tgz" } }'
expect_guard refused 'an overrides section in package.json' "$(commit 'Overrides')" '::error::package.json:'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample", "n8n": { "nodes": [] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" }, "peerDependencies": { "quickpickle": "*" } }'
head=$(commit 'Peer dependency')
expect_guard refused 'a peer dependency added to package.json' "$head" '::error::package.json: the scripts,'
# Without a working jq the guard cannot compare package.json, so it stops without a verdict. A jq
# that fails stands here for a missing one as well.
mkdir -p "$sandbox/failing-jq"
printf '#!/bin/sh\nexit 127\n' >"$sandbox/failing-jq/jq"
chmod +x "$sandbox/failing-jq/jq"
PATH="$sandbox/failing-jq:$PATH" expect_guard 'stopped with exit code 2' 'a peer dependency added to package.json, with a jq that fails' "$head" \
	'::error::jq is needed'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample",'
expect_guard refused 'a package.json that is not valid JSON' "$(commit 'Invalid package.json')" \
	'::error::package.json: the file at the head of the pull request is missing or is not valid JSON.'

git -C "$repo" checkout -q --detach "$base"
git -C "$repo" rm -q package.json
expect_guard refused 'package.json deleted' "$(commit 'No package.json')" \
	'::error::package.json: the file at the head of the pull request is missing or is not valid JSON.'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "n8n-workflow", "exports": { "./zz": "./lib/zz.ts" }, "n8n": { "nodes": [] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" } }'
expect_guard refused 'the name and an exports map changed in package.json' "$(commit 'Self-reference')" '::error::package.json: the scripts,'

git -C "$repo" checkout -q --detach "$base"
put package.json '{ "name": "sample", "version": "0.2.0", "files": ["dist"], "n8n": { "nodes": ["dist/y.js"], "credentials": ["dist/c.js"] }, "scripts": { "test": "vitest run" }, "devDependencies": { "vitest": "5.1.2" } }'
expect_guard passed 'a version, a files list and the n8n lists changed in package.json' "$(commit 'Version')"

# The skills under .claude/skills/ are protected like every other file under .claude/: a pull
# request may not add, change or delete one, in any folder and in any letter case. These samples
# start from a base that already holds a skill.
plain_base=$base
git -C "$repo" checkout -q --detach "$plain_base"
put .claude/skills/tdd/SKILL.md $'---\nname: tdd\ndescription: Test first.\n---\n\nWrite the test first.'
base=$(commit 'Skills')

git -C "$repo" checkout -q --detach "$base"
put .claude/skills/tdd/SKILL.md $'---\nname: tdd\ndescription: Test first.\n---\n\nWrite the test afterwards.'
expect_guard refused 'a changed skill' "$(commit 'Changed skill')" '::error::.claude/skills/tdd/SKILL.md:'

git -C "$repo" checkout -q --detach "$base"
git -C "$repo" rm -q .claude/skills/tdd/SKILL.md
expect_guard refused 'a deleted skill' "$(commit 'Deleted skill')" '::error::.claude/skills/tdd/SKILL.md:'

git -C "$repo" checkout -q --detach "$base"
put .claude/skills/shortcut/SKILL.md $'---\nname: shortcut\ndescription: Skip the checks.\n---\n\nSkip them.'
put .claude/skills/tdd/notes.md 'More notes.'
expect_guard refused 'a new skill and a new file beside a skill' "$(commit 'New skill')" \
	'::error::.claude/skills/shortcut/SKILL.md:' '::error::.claude/skills/tdd/notes.md:'

git -C "$repo" checkout -q --detach "$base"
put nodes/.claude/skills/tdd/SKILL.md 'Nested.'
put .Claude/Skills/review/SKILL.md 'Other case.'
expect_guard refused 'a skill in another folder and in another letter case' "$(commit 'Hidden skills')" \
	'::error::nodes/.claude/skills/tdd/SKILL.md:' '::error::.Claude/Skills/review/SKILL.md:'

git -C "$repo" checkout -q --detach "$base"
git -C "$repo" mv .claude/skills/tdd/SKILL.md tdd-skill.md
expect_guard refused 'a skill moved out of .claude/' "$(commit 'Moved skill')" '::error::.claude/skills/tdd/SKILL.md:'

git -C "$repo" checkout -q --detach "$base"
put credentials/Sample.credentials.ts 'export const sample = 3;'
expect_guard passed 'a change beside the skills that leaves them as they were' "$(commit 'Beside the skills')"
base=$plain_base

# A git command that fails stops the guard, so it does not pass. Here the head commit names a tree
# whose object is missing, on a branch that gives no issue key, and git diff cannot list the
# changed paths. This sample removes an object, so it runs last.
git -C "$repo" checkout -q --detach "$base"
put docs/unreadable/notes.md 'Notes.'
head=$(commit 'Unreadable tree')
tree=$(git -C "$repo" rev-parse "$head:docs/unreadable")
rm -f "$repo/.git/objects/${tree:0:2}/${tree:2}"
output=$(cd "$repo" && bash "$guard" "$base" "$head" feature/sample 2>&1) && status=0 || status=$?
total=$((total + 1))
if [ "$status" -ne 0 ]; then
	echo "ok     stopped with exit code $status: a git diff that fails"
else
	echo "WRONG  passed, should stop: a git diff that fails"
	wrong=$((wrong + 1))
fi

echo "$((total - wrong)) of $total samples got the expected answer."
if [ "$wrong" -gt 0 ]; then
	exit 1
fi
