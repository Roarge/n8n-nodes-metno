# ROA-7 acceptance tests: the MET Norway Weather API credential and its test

Files: `credential.feature` (the scenarios of the issue, unchanged) and `credential.steps.mts` (their step definitions).

## The credential type

- The steps find the credential types the package provides as n8n does: every entry of `n8n.credentials` in `package.json` must have the form `dist/credentials/<Name>.credentials.js`. The steps load `credentials/<Name>.credentials.ts` with a dynamic `import()` and create the exported class named `<Name>` with `new <Name>()`, without arguments. `<Name>` is yours to choose.
- Criterion 1 needs exactly one entry in `n8n.credentials`, with `displayName` `MET Norway Weather API`. The other scenarios use the one type whose `displayName` is that text.
- The steps read these fields of the instance: `name`, `displayName`, `properties`, `test` and `authenticate`.
- Contact is the property whose `displayName` is `Contact`. The steps read its `name`, `type` (must be `'string'`), `required` (must be `true`), `default` (must be `''`) and `typeOptions.password` (must not be `true`). Credential data is handed over as `{ [<name of the Contact field>]: <Contact> }`.

## The check before a node request (criteria 3 to 5)

One module, `nodes/MetNorwayWeather/credential.ts`, with this named export:

```ts
import type { IExecuteFunctions } from 'n8n-workflow';
export async function getContact(context: Pick<IExecuteFunctions, 'getCredentials' | 'getNode'>): Promise<string>;
```

- The node calls it before every request. The steps give it a fake context with `getNode()`, `getCredentials(type)` and `helpers`. Any call of a `helpers` function counts as a request.
- With no credential selected, `getCredentials` rejects with a `NodeOperationError`, as n8n's does. With a credential, it resolves to the credential data when `type` is the `name` of the credential type, and rejects otherwise.
- For no credential or a Contact that `checkContact` refuses, the promise must reject with a `NodeOperationError` from `n8n-workflow` (not a `NodeApiError`). Its `message` must be `The Contact in the MET Norway Weather API credential cannot be used` and its `description` must be `Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.`
- The tests do not check what it resolves to for a usable Contact.
- The steps load the module with a dynamic `import()` of the path above, with its `.ts` extension.

## The credential test (criteria 6 to 8)

A credential-test function (`ICredentialTestFunction`) can only send with `this.helpers.request`, which the n8n linter rejects as deprecated. So the tests use n8n's declarative credential test:

- `test` is an `ICredentialTestRequest`. Its `request` has plain values and no expressions: no string in it may start with `=`.
- `authenticate` is a function `(credentials, requestOptions) => Promise<IHttpRequestOptions>`. For a refused Contact it must throw (or reject), so nothing is sent. Otherwise it returns the options with the `User-Agent` header from `buildUserAgent` in `credentials/userAgent.ts`.

The steps run the test the way n8n does:

1. They copy `test.request` and set its `headers` to an object.
2. They call `authenticate` as a method of the instance, with the credential data and that copy.
3. They pass the options it returns to a fake `httpRequest`, which records them. If the status is outside 2xx and `ignoreHttpStatusErrors` is not `true`, the fake throws.
4. The test fails if anything throws, or if a `responseSuccessBody` rule in `test.rules` matches the body. Otherwise it passes.

What the steps read from the recorded options:

- The method: absent counts as GET.
- The URL: `url`, or `baseURL` and `url` combined as axios combines them. It must be exactly `https://api.met.no/weatherapi/locationforecast/2.0/status.json`, with no `?` and with `qs` absent or empty.
- Exactly one `User-Agent` header, with the name compared without regard to case. It must equal `n8n-nodes-metno/<version> https://vaerlogg.no/kontakt`, with the version read from `package.json` when the test runs.

## Step texts

The step files of all features are loaded together. Every step text of `credential.feature` is defined in `credential.steps.mts` and must not be defined again elsewhere.

`exactly one request is sent` is also defined in `test/acceptance/ROA-8`. The definition here has priority 1, so it wins. In a scenario of this feature it counts the requests recorded here. In any other scenario it checks `state.roa8.sent` exactly as ROA-8's definition does.

## Not covered

The forms of Contact that are accepted (ROA-5), the exact User-Agent text (ROA-6), the operations that send requests (ROA-11 onwards), the placeholder (ROA-35), the icon (ROA-37), and any message for a failed credential test.
