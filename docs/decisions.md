# Decisions

A log of design choices and the reason for each. This file holds entries 1 to 33 and gets no new ones. From 4 December 2026 the choices made for an issue are in a file of their own under `docs/decisions/`, named after the issue, so that two changes open at the same time do not edit the same lines. Do not rewrite old entries. If a choice is reversed, the file of the issue that reverses it says so and names the entry.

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


## 16. The Contact check is one pure function in `credentials/contact.ts`

Date: 2026-12-04

ROA-5 needs a yes or no answer on a Contact that the credential, every request and the credential test all use. The check takes the Contact text and returns whether it can be used, with a reason for a refusal. It reads no file, no environment variable and no network. The file sits under `credentials/` because the build compiles that folder and the type check covers it. Helper code under `shared/` would be neither built nor type-checked, since the configurations list only `credentials/` and `nodes/`.

## 17. The Contact is trimmed, then judged, and length counts characters

Date: 2026-12-04

The value is trimmed with the JavaScript `trim`, which also removes non-breaking and other Unicode spaces at the ends. The 200-character limit counts characters, meaning code points, so an astral symbol such as an emoji counts once. Counting UTF-16 code units would refuse a Contact of 150 emoji that a reader would count as 150 characters.

## 18. Control characters and line breaks

A Contact is refused if any code point is a C0 control (U+0000 to U+001F), a delete or C1 control (U+007F to U+009F), or the Unicode line separator U+2028 or paragraph separator U+2029. The check is a loop over code points rather than a regular expression, because the n8n lint rule `no-control-regex` rejects control characters in a pattern and its rules may not be disabled. Spaces inside a Contact are allowed, since the requirement names only control characters and line breaks.

## 19. An email address or a web address

A Contact with no `http://` or `https://` scheme (any letter case) and exactly one `@` is judged as an email address: the text before the `@` is the local part, which must be non-empty and may hold any character, including `/`, and the text after it is the host. A Contact with a scheme is a web address, and its host is the text after the scheme up to the first `/`, `?` or `#`. A Contact with no scheme and no `@` is a web address too. A Contact with no scheme and more than one `@` is refused. So `okhttp/drift@vaerlogg.no` is an email address, which lets the banned-name rule of R-ID-05 refuse it for the reason the issue gives.

A web address may carry a user part before `@` and a port after the host. The user part is dropped and the port is dropped, so `https://drift@vaerlogg.no` and `vaerlogg.no:8080` are judged by `vaerlogg.no`. The requirements leave this open (see ROA-5), and the reserved-host rule must not be avoidable by adding a port. A value such as `vaerlogg.no/a@b` has an `@` with no scheme, so it is an email address with the host `b`, and it is refused for having no dot in the host.

## 20. What a usable host is

A host, once lower-cased and with one trailing dot removed, is usable only if it has no whitespace and none of the characters `/ \ ? # @ : [ ]`, contains a dot, and has no empty label, so `.no` and `vaerlogg..no` are refused. A trailing dot is one spelling of the same name, so `example.com.` is refused like `example.com`. Hosts are compared in lower case, so `EXAMPLE.COM` is refused: the requirements do not say whether host checks ignore case (see ROA-5), and refusing the spelling costs a user nothing. Non-ASCII letters in a host, such as `værlogg.no`, are not restricted.

## 21. The reserved-host rule

R-ID-06 refuses `example.com`, `example.net` and `example.org` and any subdomain of them, `localhost`, and any host ending in `.example`, `.test`, `.invalid` or `.localhost`. A host that only resembles one of them, such as `notexample.com` or `example.com.vaerlogg.no`, is not refused by this rule.

## 22. Banned names, MET's examples and banned words

MET's example contacts `acmeweathersite.com`, `support@acmeweathersite.com` and `github.com/acmeweatherapp` are refused only when the whole trimmed Contact equals one of them, ignoring case. `https://acmeweathersite.com` is not refused, because R-ID-05 names the contacts exactly. A Contact that contains `mytestapp` or `mozilla` anywhere is refused, ignoring case. A Contact equal to `okhttp`, `dalvik`, `fhttp` or `java`, ignoring case, or starting with one of them followed by `/`, is refused. `java.vaerlogg.no` and `javavaer.no` are not refused.

## 23. Refusal reasons

Each refusal carries an English reason for tests and for the message that ROA-7 writes. The reasons are not the user-facing text of R-ID-07, which ROA-7 owns.

## 24. Latitude and longitude are rounded on their decimal digits

Date: 2026-12-04

The node rounds a coordinate to four decimals on its decimal digits, not with binary arithmetic, so that 59.91395 goes out as 59.914 although its binary form lies just below the half (R-CO-01). A number is first written in its shortest form, which JavaScript gives, and an exponent form is expanded to plain digits. Text is taken as written. Halves round away from zero, and rounding never cuts digits off.

The rounded text has no trailing zeros, no exponent and no minus sign on zero (R-CO-02). The range check runs after rounding, so 90.00004 is accepted as 90 and 90.00005 is refused (R-CO-03).

Choices the issue left open:

- Text is accepted only as an optional minus sign, digits, and optionally a dot and more digits. A leading plus, a trailing dot, a leading dot, spaces, and exponent notation such as `6e1` are refused as not dot-decimal. The reason is that the text is sent as written, and MET takes only plain decimals.
- A refused value gives a `NodeOperationError` whose message names the parameter (`Latitude` or `Longitude`). It is an input error, not a `NodeApiError`, because no response from MET exists.
- The module is `nodes/MetNorwayWeather/coordinates.ts`, which the acceptance tests import. It is not yet listed in the `n8n` section of `package.json`, because no node is listed until the first node is added.

## 25. Offset is checked before any request, and + is encoded as %2B

Date: 2026-12-04

MET does not check the Offset of the Sun and Moon operations, so a wrong value gives plausible but wrong times (`offset=%2B25:00` returned 200). `nodes/MetNorwayWeather/offset.ts` checks the Offset against `+HH:MM` or `-HH:MM`, with minutes 00 to 59, a value from `-12:00` to `+15:00`, and `-00:00` refused, and throws a `NodeOperationError` for anything else before any request is made. The check is a single function that returns the value for the query, so the request code cannot send an unchecked Offset.

The sign `+` is replaced by `%2B` in the value itself, and the colon is left as typed. This matches the requests MET answered when the fixtures were recorded. The value must not be passed through a query builder that encodes it again, because `%2B` would become `%252B`.

Choices the issue left open:

- A space around an otherwise valid Offset, such as ` +01:00` or `+01:00 `, is refused and not trimmed. The user sees the error and corrects the field, and no value is silently changed.
- The refusal message names the form and the range. The error carries a description with the accepted form. No wording was given by the issue, so these are the node's own words.
- `-00:30` and similar negative offsets within the range are accepted as typed. Only `-00:00` is refused, as the rule for GMT requires.

## 26. The User-Agent is built in `credentials/userAgent.ts` from the version of `package.json`

Date: 2026-12-04

`buildUserAgent(contact)` returns `n8n-nodes-metno/<version> <contact>`. The version is read by importing `package.json` in the module, so a release needs no change in the node: the build emits a copy of `package.json` into `dist/`, next to the compiled module, and the import resolves there. A constant typed by hand would drift from the manifest, which is what R-ID-03 is meant to prevent.

Choices the issue left open:

- The Contact is trimmed with the JavaScript `trim`, the same rule as the Contact check (entry 17). Nothing else is changed: no scheme is added and the letter case is kept.
- The function does not judge the Contact. Its callers pass only a Contact that the Contact check accepts (ROA-5), and the refusal is ROA-7's.
- The function takes its one argument and reads no file at run time, so no node or credential code touches the file system (AGENTS.md).

Test support: `features/steps/contact.steps.mts` keeps its Contacts in the world of each scenario instead of in module variables, and reads `state.contact` for the single-text step, which `test/acceptance/ROA-6` defines. Without this, the scenarios of `features/contact.feature` that use the single-text step would fail.

## 27. Requests of one execution run one at a time, 200 ms apart

Date: 2026-12-04

`createMetRequester(send, contact)` in `nodes/MetNorwayWeather/transport.ts` returns a function for one execution. Each call joins a queue: the request starts only when the one before it has settled, and no earlier than 200 ms after the earlier request's start (R-REQ-04). The gap counts from the start, so a request that ends in a network fault still leaves the 200 ms before the next (ROA-8 scenario 7). A new execution gets a new queue and starts at once, because the issue spaces requests within one execution only.

The 200 ms is the value R-REQ-04 gives. It keeps one node at a quarter of MET's limit of 20 requests a second.

## 28. The transport never sends a request again, and leaves the status to the caller

Date: 2026-12-04

Each call of the returned function sends exactly one request. A failing status (403, 429, 5xx) or a network fault (`ECONNRESET`, `ECONNREFUSED`) is not retried, because R-REQ-05 leaves retrying to the n8n settings a user chooses. The transport resolves with the status code, the headers and the body for any answer that arrives, and rejects only when there is no answer. How a failing status is reported is ROA-21's task, so the transport does not turn statuses into errors.

The HTTP helper is called with `ignoreHttpStatusErrors: true`, so that n8n does not throw on a failing status before the transport sees it. It is called with `encoding: 'arraybuffer'` and `returnFullResponse: true` so that the body arrives as bytes that the transport decodes itself.

## 29. Bodies are decoded with the web `DecompressionStream`

Date: 2026-12-04

MET answers with `Content-Encoding: gzip` for some products and with no encoding for others (Tidalwater), so the transport decodes what it is given. `gzip` and `x-gzip` are decoded, and `deflate` is decoded in the zlib form with a fall back to the raw form. An empty or `identity` encoding is returned as it is. Any other encoding fails the request with a plain error naming the encoding.

The decoding uses the global `DecompressionStream` rather than `node:zlib`, because the n8n Cloud rule for community nodes refuses imports of modules outside its allow-list, and `zlib` is not on it.

A body whose content type is `application/json` is parsed as JSON. Any other body is read as UTF-8 text, with the leading space of Tidalwater's first line kept. A JSON body that does not parse fails with the parser's error; bodies that do not parse are ROA-22's task.

Risk for the node that uses this: n8n's HTTP helper may decode gzip itself. If it does, the transport would receive bytes that are not compressed and fail to decode them. The node issue must check this against n8n's helper before it is wired in.

## 30. Altitude is rounded to whole metres with the coordinate rules and refused outside -500 to 9000

Date: 2026-12-04

`prepareAltitude(node, altitude)` in `nodes/MetNorwayWeather/altitude.ts` rounds an optional Altitude to the nearest whole metre, halves away from zero, on the shortest decimal form of the value, and checks the rounded value against -500 to 9000 (R-CO-04). It returns the text for the query, or `undefined` when no Altitude is given, and throws a `NodeOperationError` before any request for a refused value. It reuses `toPlainDecimal` and `roundToDecimalPlaces` from `coordinates.ts`, which are now exported, so the two inputs round by one rule.

Choices the issue left open:

- An empty text, as well as no value, counts as not set and sends nothing. A form field left empty arrives as an empty text, and the issue says an empty Altitude is simply not sent.
- The bounds -500 and 9000 are the ones the issue gives. MET states no range, so they are the node's own choice.
- Zero is sent as `0` even when the input is a small negative fraction such as `-0.4`, the same rule as for coordinates (R-CO-02).
- The refusal messages are the node's own words. The issue names no message text for Altitude.
## 31. The credential is a declarative test, and authenticate refuses a Contact the node would refuse

Date: 2026-12-04

The credential test is an `ICredentialTestRequest`, not an `ICredentialTestFunction`. A test function can only send with `this.helpers.request`, which the n8n linter rejects as deprecated. The request is `GET https://api.met.no/weatherapi/locationforecast/2.0/status.json` (R-ID-08), with no expressions in it.

`authenticate` is where a refused Contact stops the test (R-ID-09). It runs before the request is sent and throws when `checkContact` refuses the Contact, so nothing is sent. Otherwise it returns the request with the `User-Agent` from `buildUserAgent`. The reason for the refusal is put in the thrown error's text, because the specification gives no message for a failed credential test.

This is how n8n's `n8n-workflow` 3.4.1 types describe the declarative test, and the acceptance steps follow the same model. The installed n8n was not run here, so whether n8n reports a throw from `authenticate` as a failed test is not checked against a live installation.

## 32. The credential type: name, one Contact field, a built-in icon and the package homepage

Date: 2026-12-04

The class is `MetNorwayWeatherApi` in `credentials/MetNorwayWeatherApi.credentials.ts`. Its name is `metNorwayWeatherApi`. The one field is `contact`, a plain string field, required, with the empty default and no password option (R-ID-01, R-ID-02). The name of the field is a choice the issue leaves open. The acceptance steps read it from the field's `displayName`.

Choices the issue leaves open:

- The credential needs an `icon` and a `documentationUrl` for the n8n linter to pass. No icon file is added, because the icon is ROA-37. The icon is the built-in Font Awesome `fa:cloud`, which needs no file and no binary. ROA-37 may replace it with an SVG.
- The `documentationUrl` is the package homepage, the only page that exists for the package.
- No `placeholder` is given. The Contact placeholder and its example are ROA-35.

The file is listed in `n8n.credentials` in `package.json`. Only the credential is listed. The helper in `nodes/MetNorwayWeather/credential.ts` is not a node and is not listed.

## 33. getContact stops every request when the credential or its Contact cannot be used

Date: 2026-12-04

`getContact(context)` in `nodes/MetNorwayWeather/credential.ts` is called before every request. It reads the credential of type `metNorwayWeatherApi` and passes the Contact to `checkContact`. When no credential is selected, or the Contact is refused, it throws a `NodeOperationError` with the message `The Contact in the MET Norway Weather API credential cannot be used` and the description the specification gives (R-ID-07). The error is an input error, not an API error, because no response from MET exists.

Choices the issue leaves open:

- Any failure to read the credential is treated as "no credential", so the same error is given for a missing selection and for a credential that cannot be read. The underlying n8n message is not shown, because the issue fixes the message.
- The specific reason that `checkContact` gives (for example "The host ... must contain a dot.") is not shown to the user, because the issue fixes the description word for word. The reason is kept in the credential's authenticate error for the credential test, where no description is given.
- A usable Contact is returned trimmed, which is the value `buildUserAgent` sends.
