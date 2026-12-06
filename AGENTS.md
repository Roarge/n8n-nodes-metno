# Instructions for contributors

These rules apply to everyone who changes this repository, human or AI.

## What this package is

`n8n-nodes-metno` is an n8n community node package for the MET Norway Weather API at https://api.met.no. It is meant to meet the standard n8n sets for verified community nodes. It is under development and not yet published.

Out of scope: forecasts of road ground conditions and of icing. Do not add operations for them.

## What to build from

`docs/specification.md` describes what the package does when it is finished, and `docs/requirements.md` lists every rule in it with an id such as `R-CO-01` and where the rule comes from. An issue names the requirements it covers. Where those two documents are more specific than this file, they decide. If one of them looks wrong or contradicts a recorded response, say so in your hand-over summary and do not change it.

`test/fixtures/` holds responses recorded from the live API, each with a `.meta.json` file that gives the request and the response headers. `test/fixtures/README.md` lists them. Do not change or add files there. Test data you make up yourself goes beside the test that uses it.

## n8n rules that constrain the code

- No run-time dependencies. `dependencies` in `package.json` stays empty. `n8n-workflow` is a peer dependency provided by n8n. Development tools go in `devDependencies`.
- No access to environment variables or the file system in node or credential code. Everything the node needs comes from its parameters and credentials.
- English only, in the node interface, error messages and documentation.
- Follow the n8n node conventions: a Resource field (Title Case names) and an Operation field with an `action` label on every operation (Sentence case, such as "Get forecast for location"). Group operations under resources once there are more than five. Use n8n's HTTP helpers with credentials, not a hand-built request with manual authentication.
- Node code lives in `nodes/` and credential code in `credentials/`, written in TypeScript. List every built file in the `n8n` section of `package.json`.
- `npm run lint` runs the n8n linter. Do not disable its rules in node or credential code.
- While the package has no node, `eslint.config.mjs` turns off two `package.json` rules and `n8n.strict` is false. The pull request that adds the first node restores the default `eslint.config.mjs` and sets `n8n.strict` to true. Lint stops with that instruction once a node is listed.

## MET Norway rules the node must make users follow

Source: https://api.met.no/doc/TermsOfService

- Every request carries a User-Agent that identifies the user's application and gives contact details (an email address or website). Each user supplies this in the node's credentials. Never hard-code a User-Agent, contact address or default value of that kind.
- HTTPS only.
- Send latitude and longitude with at most four decimals. The specification says how to round.
- Do not repeat a request before the time in the `Expires` response header. When asking again, send `If-Modified-Since` with the exact value of the previous `Last-Modified`, and handle `304 Not Modified`.
- Stay far below 20 requests a second in total. Never retry in a tight cycle. Treat `429` as a signal to back off and `403` as a likely User-Agent problem, and say so in the error message.
- Support redirects and gzip.
- Credit the data with "Data from MET Norway" where the node presents it, as the CC BY 4.0 licence requires.
- Nothing may suggest the node is made by Yr, NRK or MET Norway. The word "Yr" must not appear in the name of the node or the package.

## How to work

1. One issue per branch, named `issue/<issue-key>-<slug>`, for example `issue/ROA-12-hourly-forecast`. An issue key is capital letters, a hyphen and a number, such as `ROA-12`.
2. Test first. Write a failing test for the behaviour, then the code that makes it pass.
3. Tests never call the live API. Use recorded responses saved under `test/fixtures/`. A guard loaded into every test fails any test that makes a real network call.
4. Acceptance tests under `test/acceptance/<issue-key>/` are frozen. Read `test/acceptance/README.md`. If one looks wrong, say so in the summary you hand over with your work, which goes into the pull request description. Never edit it.
5. Make small commits with plain, descriptive messages. Do not name the tool, model or vendor used to write a change, in commit messages, code, comments, file names or your hand-over summary, and add no co-author or generated-by line. A change is judged on what it does.
6. Add an entry to `CHANGELOG.md` for every change a user of the node would notice, at the end of the list under the current heading.
7. Record every design choice, with the reason, in `docs/decisions/<issue-key>.md`, one file for each issue, for example `docs/decisions/ROA-10.md`. Create the file if the issue has none. Add nothing to `docs/decisions.md`, which holds the earlier entries. Two changes that are open at the same time then never edit the same lines.
8. Run `npm run check` before you finish. It runs lint, type check, build and all tests.

`.claude/skills/` holds skills for the way this project works: `tdd`, `codebase-design`, `domain-modeling`, `diagnosing-bugs`, `code-review` and `n8n-node-practice`. Each is a `SKILL.md` with a short description of when it applies. Read one when its description fits the task. They follow this file, and where they differ, this file decides.

An automatic check rejects a pull request that changes any of these protected paths:

- anything under `.github/`, `test/support/` or `test/fixtures/`
- `scripts/check.sh`, `AGENTS.md` and `test/acceptance/README.md`
- `docs/specification.md` and `docs/requirements.md`
- `vitest.config.mts`, `tsconfig.json` and `tsconfig.typecheck.json`
- in any folder, a file a tool could load in place of a configuration file: another `vitest.config.*`, `vite.config.*` or `vitest.workspace.*`, an `eslint.config.*` other than `eslint.config.mjs` at the top, or an `.eslintrc` or `.eslintignore` file
- `.npmrc`, `.nvmrc`, `.node-version`, `.tool-versions`, `.yarnrc` files, `.pnpmfile.cjs` and `pnpm-workspace.yaml`
- a `tsconfig.json`, `tsconfig.*.json` or `package.json` below the top folder
- `.gitmodules` and anything under `.husky/`
- anything under `features/`, and any `*.feature`, `*.feature.md` or `*.steps.*` file outside `test/acceptance/<issue-key>/` for the issue of the branch
- under `nodes/` and `credentials/`, any file other than `.ts`, `.json`, `.svg` and `.png`
- any path through a folder named `node_modules`, an `npm-shrinkwrap.json` in any folder, and `.tgz` and `.tar` archives
- in any folder, a file or folder that coding agents or editors read as instructions or settings, such as a second `AGENTS.md`, an `.mcp.json`, or anything under `.claude/`, `.vscode/` or `.devcontainer/` (`.github/scripts/pr-guard.sh` has the full list of names)
- `package-lock.json`, and the `scripts`, `dependencies`, `devDependencies`, `peerDependencies`, `optionalDependencies`, `overrides`, `bundledDependencies`, `bundleDependencies`, `workspaces`, `name`, `exports`, `imports`, `main`, `module`, `type` and `browser` fields of `package.json` (other fields, such as `version`, `files` and `n8n`, may change)
- a symbolic link or a gitlink (submodule entry), in any folder

The check compares these names in any letter case. It also rejects a pull request that edits acceptance tests, deletes or renames a test file, marks a test as skipped, focused, todo or expected to fail, or makes it conditional with `.skipIf` or `.runIf`, or comes from a branch under `issue/` without an issue key. If you need a protected file changed, say so in your hand-over summary.

## Where tests go

- Unit tests: `test/**/*.test.mts`.
- Feature files (`*.feature`) and step files (`*.steps.*`) for an issue live only in its own directory, `test/acceptance/<issue-key>/`, where they are the agreed tests. A pull request adds, changes or deletes none anywhere else, and nothing under `features/`, which holds older scenarios. The feature files of `test/acceptance/<issue-key>/` run with the step files of their own directory, of `features/steps/` and of the older directories listed in `test/support/feature-projects.mts`, and a definition in their own directory wins over any other of the same text. A step without a definition fails the run, and the run refuses a step priority that is not between -1000 and 1000. A skip tag on a scenario fails the run like any other skipped test. A file under `features/` or `test/acceptance/` named `*.feature.md`, or `*.feature` in another letter case, would not run, so the test run stops when one exists.
- Recorded API responses: `test/fixtures/`, which pull requests do not change.

The run fails when a test ends as skipped or todo, when a test is marked as expected to fail, or when a test file collects no tests. A focused test fails the run as well. So does a step whose regular expression has a capturing group inside another, or whose function takes more parameters than the step gives it: the state, one value for each top-level group or parameter of the pattern, and the data table or doc string if the step has one. The pull request check refuses `.skip`, `.todo`, `.fails`, `.skipIf` and `.runIf` on any object, whether called or only read and whether written with a dot or as `['skip']`, `.only` on a test function, and scenario tags that skip, focus or postpone a scenario or expect it to fail.

The run also reads every code file under `nodes/` and `credentials/` with the TypeScript compiler (`test/support/node-imports.test.mts`) and fails, naming the file, the line and the module name, when an import, an export with a module name, an `import('x')` type or an `import x = require('x')` names anything other than the modules below. The pull request check runs the same check, as the base branch has it, on the code under `nodes/` and `credentials/` of the pull request. Accepted are:

- a relative path that leads to a file in `nodes/` or `credentials/`, or to `package.json` at the top
- a package listed under `dependencies` or `peerDependencies` in `package.json` (at present only `n8n-workflow`), or a path inside it with no `.` or `..` part

Module names are written with letters, digits and `@ . _ / -`. A dynamic `import(` fails the run whatever it names, and so does `import.meta` in any form, as the package is built as CommonJS. The run also fails where the code uses the module system's own `require` or `module`, reads a property named `require` from an object (`x.require`, `x['require']` or `const { require } = x`), or uses a name starting with `__vite` or `__vitest` as a value. Development dependencies and built-in modules such as `node:https` are not accepted. Code that the node and the credentials share belongs under `nodes/` or `credentials/`.

Test files use the `.mts` extension because the n8n linter checks every `.ts` file as shipped node code and rejects import statements of test packages such as `vitest` there. In tests, import TypeScript files with their extension, for example `'../nodes/<Name>/<Name>.node.ts'`.

## What done means

- The issue's acceptance tests pass, unchanged from their newest `tests/<issue-key>/v<n>` tag.
- New behaviour has tests written before the code.
- `npm run check` passes on Node 24.
- `CHANGELOG.md` and the issue's file under `docs/decisions/` are up to date.
- Your hand-over summary, which goes into the pull request description, describes what changed and names any acceptance test you think is wrong.
