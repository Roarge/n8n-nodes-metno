---
name: n8n-node-practice
description: How n8n expects a community node to be built, as it applies to this package. Use when adding or changing the node, its parameters, resources or operations, its credential, its errors or its output, or when checking a change against n8n's conventions and verification guidelines.
---

# n8n node practice

What n8n asks of a community node, in this project's words, with the n8n page each point rests on. `AGENTS.md` and `docs/specification.md` come first where they are more specific. n8n's pages change, so where a page and this summary differ, the page holds.

This package is one programmatic-style node, `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, with an `execute()` method, and one credential, `credentials/MetNorwayWeatherApi.credentials.ts`. n8n recommends the declarative style for plain REST nodes and keeps the programmatic style for cases such as nodes that transform data, which is where this node sits ([code standards](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/code-standards.md)).

## Node and credential structure

- The node's description gives `displayName`, `name`, `icon` (a `file:` SVG, square or nearly so), `group`, `description`, `defaults`, `inputs` and `outputs` (as `NodeConnectionTypes.Main`, not string literals), `credentials` and `properties` ([standard parameters](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/base-files/standard-parameters.md)). Do not set `defaults.color`.
- The node's display name has no word "node" in it ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)).
- A credential has `name`, `displayName`, `documentationUrl`, `properties`, an `authenticate` that adds what requests need, and a `test` request n8n uses to check it ([credentials files](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/credentials-files.md)). Sensitive fields are password fields (`typeOptions: { password: true }`) ([UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)). Here the credential carries the user's User-Agent and contact, which `AGENTS.md` says is never hard-coded or given a default.
- Every built node and credential file is listed in the `n8n` section of `package.json`.

## Parameters and display options

- Text case: Title Case for the node name, parameter display names and option names. Sentence case for action labels, descriptions, hints and tooltips. A one-sentence tooltip or hint has no full stop ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md), [UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)).
- Show resources, operations and required fields when the node opens. Put optional fields in a collection (`type: 'collection'`), ordered alphabetically, and give each a default that is the value the node uses when it is not set, saying so in its description ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md), [node UI elements](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/node-ui-elements.md)).
- Use `displayOptions` with `show` (or `hide`) to show a field only for the resources and operations it applies to, and to hide a field until the field it depends on has a value ([node UI elements](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/node-ui-elements.md)).
- Reuse an internal parameter name across operations when it means the same thing, so a user's value survives a change of operation. Only one field of that name may be visible at a time ([code standards](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/code-standards.md)).
- Lists have a default, the most used option, and are sorted alphabetically. A toggle's description starts with "Whether to". Use the service's own terms: MET's names for its products, not API jargon ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)).
- Dates take ISO 8601 strings ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)).
- When a response has more than ten fields, offer a Simplify option that returns at most ten, the most useful first, with nested fields flattened ([UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)). The specification says how this node's Simplified and Raw outputs differ.

## Resources and operations

- With more than one kind of thing to act on, the first field is **Resource** and the second **Operation** ([code standards](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/code-standards.md), [node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)).
- Each operation has a `name` in Title Case that need not repeat the resource ("Get"), an `action` in sentence case that names the resource ("Get forecast for location"), and a `description` in sentence case that names the resource ([UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)).
- Use n8n's standard operation names where they fit: Get, Get Many, Create, Update, Delete, Create or Update ([UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)). The subtitle is built from the operation and resource ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)).

## Errors

- `NodeApiError` is for a failed request or an error answer from the API: HTTP failures, authentication, rate limits, an unavailable service. Wrap the caught error and give a clear `message` with the detail in `description` ([error handling](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/error-handling.md)).
- `NodeOperationError` is for everything not caused by a response: invalid input, missing parameters, data that cannot be transformed. Pass `itemIndex` so n8n links the error to the item that caused it ([error handling](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/error-handling.md)).
- Only the main message goes in the red title. More goes in the description, shown under Details ([node UI design](https://docs.n8n.io/connect/create-nodes/plan-your-node/node-ui-design.md)). `AGENTS.md` adds what this node's messages say for MET's `403` and `429`.
- A catch block wraps what it catches in one of the two classes, and does not swallow it (the lint rule `require-node-api-error`, [node linter](https://docs.n8n.io/connect/create-nodes/test-your-node/node-linter.md)).
- n8n's error classes accept a `failure` option that states the cause (`rate-limited`, `credential-invalid` and others), available from n8n 3.37. Declare only a cause the response proves ([error handling](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/error-handling.md)). Check the `n8n-workflow` version in `package.json` before relying on it.

## Continue On Fail and paired items

- In `execute()`, handle items one at a time. When an item fails and `this.continueOnFail()` is true, return an item with `{ error: message }` in its JSON and a `pairedItem` that points at the input item, then go on with the next. Otherwise throw, with `itemIndex` ([error handling](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/error-handling.md)).
- Every item a programmatic node returns carries `pairedItem`, the index of the input item it came from, so later nodes' expressions can find their source ([item linking](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/item-linking.md), [execute method](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/base-files/programmatic-style-execute-method.md)). The lint rule `missing-paired-item` checks it.
- Never change the data from `this.getInputData()`, which other nodes share. Build new items ([code standards](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/code-standards.md)).

## Request helpers

- Requests go through `this.helpers.httpRequestWithAuthentication.call(this, '<credential name>', options)` when a credential applies, or `this.helpers.httpRequest(options)` when none does. No third-party HTTP library and no hand-built authentication ([code standards](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/code-standards.md), [HTTP request helpers](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/http-request-helpers.md)).
- Options include `url`, `method`, `headers`, `qs`, `body`, `encoding`, `returnFullResponse` (body, headers, status code and message, which this node needs for `Expires`, `Last-Modified` and `304`) and `disableFollowRedirect`. Redirects are followed unless that is set. The old `this.helpers.request` is removed and is not used ([HTTP request helpers](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/http-request-helpers.md)).

## The linter

- `npm run lint` runs `n8n-node lint`. With the `eslint.config.mjs` here it applies the `recommended` rules of `@n8n/eslint-plugin-community-nodes` (version 1.4.1 through `@n8n/node-cli` 1.4.2) and the community rules of `eslint-plugin-n8n-nodes-base`, over node files, credential files and `package.json` ([node linter](https://docs.n8n.io/connect/create-nodes/test-your-node/node-linter.md), [n8n-node tool](https://docs.n8n.io/connect/create-nodes/build-your-node/using-the-n8n-node-tool.md)). `eslint.config.mjs` is n8n's configuration and is not edited, and rules are not disabled in node or credential code (`AGENTS.md`).
- Rules that bear most on this node include `credential-test-required`, `credential-password-field`, `missing-paired-item`, `require-node-api-error`, `no-http-request-with-manual-auth`, `no-restricted-globals` and `no-restricted-imports` (no environment, no file system), `no-runtime-dependencies`, `node-connection-type-literal`, `resource-operation-pattern`, `operation-name-repeats-resource` and `node-usable-as-tool` ([the plugin's rule list](https://github.com/n8n-io/n8n/tree/master/packages/%40n8n/eslint-plugin-community-nodes)). Each of these is in the pinned version. The list on n8n's main branch can be ahead of it, and `npm run lint` is what counts.

## Verification guidelines

n8n verifies a community node only when it meets these ([verification guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines.md)):

- Built and checked with the `n8n-node` tool, and the linter passes, as `npx @n8n/scan-community-package <package>` checks.
- No run-time dependencies.
- No access to environment variables and no reading or writing of files. All data comes in through parameters and credentials.
- TypeScript, in a clear and consistent style, with error handling and validation.
- Everything in English: parameter names, descriptions, hints, errors and the README.
- One third-party service per package, not a copy of an existing node, and not a logic or flow-control node.
- MIT licence, a public repository whose URL matches the npm package, the same author on both, and documentation with usage, example workflows and how to authenticate.
- Published from a GitHub Action with provenance.

The UX rules above are also part of what verification checks ([UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines.md)).
