# Decisions

A log of design choices and the reason for each. Add new entries at the end. Do not rewrite old entries. If a choice is reversed, add a new entry that says so.

## 1. Vitest as the test runner

Date: 2026-12-03

The n8n project itself runs its node tests with Vitest (`packages/nodes-base` uses `vitest run`), and `@n8n/node-cli` is tested with Vitest too. Contributors who know n8n's own tests will find the same tools here. Vitest runs TypeScript without a separate compile step, and its setup files give one place to load the network guard for every test.

## 2. QuickPickle for the Gherkin scenarios

Date: 2026-12-03

QuickPickle is a Vitest plugin that runs `.feature` files as ordinary Vitest tests. This keeps one runner, one configuration and one network guard for unit tests and scenarios alike. Cucumber.js would need a second runner with its own set-up and its own copy of the guard.

A step with no definition throws "Undefined" and fails the scenario, so a scenario cannot pass by being skipped. QuickPickle's tags that skip, postpone or invert a scenario (`@skip`, `@todo`, `@wip`, `@fails`, `@soft` and similar) are turned off in `vitest.config.mts`. QuickPickle merges arrays with its defaults item by item, so the configuration passes a single unused tag name instead of an empty list.

## 3. A network guard loaded before every test

Date: 2026-12-03

MET Norway asks clients to keep traffic low and to identify themselves. Tests must be repeatable without the network. `test/support/network-guard.mts` is a Vitest setup file for both test projects. It replaces the global `fetch`, the request functions of `node:http` and `node:https`, and the connect functions of `node:net` and `node:tls`, so a real call throws a message that points to `test/fixtures/`. Each blocked attempt is also recorded, and the test fails afterwards even if the code under test caught the error. A small self-test checks the guard.

## 4. Test files use the `.mts` extension

Date: 2026-12-03

The n8n lint configuration applies the rules for shipped node code to every `*.ts` file. Those rules reject imports such as `vitest`, `quickpickle` and `node:https`, and globals such as `globalThis`. Once the first node exists, the lint configuration must be n8n's unchanged default for strict mode (see entry 6), so it cannot exempt a test folder. Test code never ships, so tests, step definitions and test support live in `.mts` files, which that configuration does not match. `tsconfig.typecheck.json` still type-checks them. The test runner also picks up `.test.ts` files, so a test written with the wrong extension fails lint instead of being silently ignored.

## 5. Tests live under `test/` and `features/`, not beside the source

Date: 2026-12-03

The build compiles everything under `nodes/` and `credentials/` into `dist/`, which is what gets published. Keeping tests out of those folders keeps them out of the package.

## 6. A temporary lint exception while the package has no node

Date: 2026-12-03

n8n's default lint configuration rejects a `package.json` with an empty `n8n.nodes` list (two rules). A package with no node cannot pass it, and this project adds no placeholder node. Until the first node exists, `eslint.config.mjs` turns off exactly those two rules for `package.json`, and `n8n.strict` is false because strict mode only accepts the unchanged default configuration. The configuration stops lint with an instruction as soon as a node is listed, so the exception cannot outlive its reason.

## 7. Pull request guard reads git objects only

Date: 2026-12-03

`.github/workflows/guard.yml` runs on `pull_request_target`, so the workflow and `.github/scripts/pr-guard.sh` always come from the base branch. The script compares commits, trees and file contents fetched as data and never runs code from the pull request. It enforces the protected files, the frozen acceptance tests (matched against the newest `tests/<issue-key>/v<n>` tag) and the ban on deleting, skipping or focusing tests. Issue keys are capital letters, a hyphen and a number, such as `ROA-12`, taken from the start of the branch name after `issue/`. A branch under `issue/` without such a key fails the check. Tags are matched exactly, so `ROA-1` never uses a tag or directory of `ROA-12`. `test/fixtures/` is not treated as test code, so recorded responses can be replaced.

## 8. Few, exactly pinned development dependencies

Date: 2026-12-03

`@n8n/node-cli` (build, lint, release), `eslint` and `typescript` follow the versions in n8n's own starter repository, which pins ESLint 9 and TypeScript 5.9. Vitest, QuickPickle and `@types/node` complete the test set-up. All are pinned to exact versions so `package-lock.json` and CI agree. Prettier and release-it from the starter are left out. release-it is only needed to cut a release from a local machine, and publishing happens in GitHub Actions.

## 9. The test set-up and the dependency list are protected

Date: 2026-12-03

An implementer could weaken the checks without touching a test: drop the acceptance folder from `vitest.config.mts`, loosen a `tsconfig`, edit the network guard, change the `test` script or add a dependency. The pull request guard therefore also rejects changes to `vitest.config.mts`, anything under `test/support/`, `tsconfig.json`, `tsconfig.typecheck.json`, `package-lock.json`, and the `scripts`, `dependencies`, `devDependencies` and `peerDependencies` sections of `package.json`. It compares those four sections between base and head with `jq`, so the version, description, `n8n` section and other fields stay editable.

`eslint.config.mjs` stays changeable for now, because the pull request that adds the first node has to restore n8n's default (entry 6). It joins the protected list once the first node is merged.

## 10. Author email in `package.json`

Date: 2026-12-03

n8n's linter requires an author email. The `author` object uses the GitHub no-reply address of the owner's account, so no contributor has to supply one. With it in place, the lint exception in entry 6 does not need to cover the author rule (`@n8n/community-nodes/valid-author`), which stays on.

## 11. A skipped test fails the run

Date: 2026-12-03

The pull request guard spots skip and only markers by pattern, and a pattern can be dodged, for example with `it['skip']`, an alias or `describe.runIf(false)`. `test/support/no-skip-reporter.mts`, loaded from `vitest.config.mts`, checks the results instead: the run fails when any test or scenario ends as skipped, todo or pending, or when a test file collects no tests, and it names each one. Both files are protected. The guard's pattern stays as an early signal.

This partly reverses entry 2. QuickPickle's `@skip`, `@todo` and `@wip` tags work again, so a tagged scenario ends as skipped and the reporter fails the run. `@fails` and `@soft` stay turned off, because they change a result instead of skipping it.


## 12. A change does not say what wrote it

Date: 2026-12-03

Commit messages, code, comments, file names and hand-over summaries do not name the tool, model or vendor used to write a change, and carry no co-author or generated-by line. Contributors here are human or AI, and a change is reviewed on what it does. Naming the author's tools invites a reviewer to judge the tool.

## 13. The specification and the recorded responses are fixed reference material

Date: 2026-12-03

`docs/specification.md` and `docs/requirements.md` say what the package does when it is finished, and `test/fixtures/` holds real responses from api.met.no, one request each, with the request and the response headers in a `.meta.json` file beside the body. Tests read the recordings and never call the live API.

The pull request guard rejects a change to any of the three. A test is only worth something if what it is checked against stays put, and a recording that could be edited in the same pull request as the code would let a wrong parser pass. A contributor who finds an error in the specification or a recording reports it in the hand-over summary, and a maintainer corrects it outside a feature pull request.

No response with status 403, 429 or a server fault was recorded on the first day, because the API did not give one within its terms. One 304 was recorded, for a text forecast. Tests that need another such response build it by hand beside the test.

## 14. A configuration file cannot be replaced by a file with another ending

Date: 2026-12-04

Vitest looks for `vitest.config` and `vite.config` with several file endings, and ESLint looks for `eslint.config.js` before `eslint.config.mjs`. Protecting `vitest.config.mts` by name therefore protected little: a pull request could add `vitest.config.ts` and the tests would run under that file, with the protected one untouched.

The pull request guard now rejects every `vitest.config.*`, `vite.config.*` and `vitest.workspace.*`, every `eslint.config.*` other than `eslint.config.mjs` at the top of the repository, and `.eslintrc` and `.eslintignore` files. It rejects these names in every folder, because a tool may read its configuration from the folder of the file it works on. `eslint.config.mjs` itself stays changeable for the reason in entry 6.

The same reasoning covers the files that choose the Node.js version and steer the package manager: `.npmrc`, `.nvmrc`, `.node-version`, `.tool-versions`, `.yarnrc` files, `.pnpmfile.cjs` and `pnpm-workspace.yaml`. CI reads the Node.js version from `.nvmrc`, and an `.npmrc` can change how every `npm` command in the checks behaves. The guard also rejects `.gitmodules` and anything under `.husky/`, since neither a submodule nor a git hook has a place in a change to this package.

A `tsconfig.json`, a `tsconfig.*.json` or a `package.json` below the top folder is rejected for the same reason: the tools that compile and run the tests read the nearest one, and no change to this package needs a second.

The list names what is known to be loaded. A list of the paths a pull request may change would be stricter, and it is left until the first nodes show which paths a normal change needs.

## 15. Instructions and settings for coding agents are not changed in pull requests

Date: 2026-12-04

`AGENTS.md` at the top of the repository was already protected. A pull request could still add an `AGENTS.md` in a subfolder, an `.mcp.json`, or one of the instruction and settings files that particular coding agents and editors look for under names of their own. Coding agents and editors read such files when the repository is opened, and some of them hold commands that are then run. A file of that kind arriving in a change would act on whoever opens the repository next, person or agent, without having been asked for.

The pull request guard rejects these file names in every folder, together with the settings folders of those tools, `.vscode/` and `.devcontainer/` among them. The names are listed in `.github/scripts/pr-guard.sh` and not here, so that this document keeps to entry 12 and names no tool or vendor. The repository keeps one set of instructions, `AGENTS.md` at the top, and it changes outside pull requests.


## 16. Latitude and longitude are rounded on their decimal digits

Date: 2026-12-04

The node rounds a coordinate to four decimals on its decimal digits, not with binary arithmetic, so that 59.91395 goes out as 59.914 although its binary form lies just below the half (R-CO-01). A number is first written in its shortest form, which JavaScript gives, and an exponent form is expanded to plain digits. Text is taken as written. Halves round away from zero, and rounding never cuts digits off.

The rounded text has no trailing zeros, no exponent and no minus sign on zero (R-CO-02). The range check runs after rounding, so 90.00004 is accepted as 90 and 90.00005 is refused (R-CO-03).

Choices the issue left open:

- Text is accepted only as an optional minus sign, digits, and optionally a dot and more digits. A leading plus, a trailing dot, a leading dot, spaces, and exponent notation such as `6e1` are refused as not dot-decimal. The reason is that the text is sent as written, and MET takes only plain decimals.
- A refused value gives a `NodeOperationError` whose message names the parameter (`Latitude` or `Longitude`). It is an input error, not a `NodeApiError`, because no response from MET exists.
- The module is `nodes/MetNorwayWeather/coordinates.ts`, which the acceptance tests import. It is not yet listed in the `n8n` section of `package.json`, because no node is listed until the first node is added.
