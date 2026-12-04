# ROA-6 acceptance tests: the User-Agent

Files: `user-agent.feature` (the scenarios of the issue, unchanged) and `user-agent.steps.mts` (their step definitions).

## What the tests rely on

One module, `credentials/userAgent.ts`, with this named export:

```ts
export function buildUserAgent(contact: string): string;
```

- `contact` is the Contact exactly as the operator typed it, surrounding whitespace included. The tests only pass Contacts that `checkContact` accepts.
- It returns synchronously the value of the User-Agent header, without the `User-Agent:` name: `n8n-nodes-metno/<version> <contact>`, where `<version>` is the `version` field of the top-level `package.json` and `<contact>` is the Contact with surrounding whitespace removed and nothing else changed.
- The steps load the module with a dynamic `import()` of the path above, with its `.ts` extension. The function must not need anything beyond its one argument.
- The tests read the version from `package.json` themselves when they run. The step for `with version 0.1.0 the value is exactly ...` puts that version in place of `0.1.0` before it compares, so a version bump does not break it.

## Step texts

The step files of all features are loaded together. These step texts are defined here and must not be defined again elsewhere:

- `the Contact is "<text>"`, defined with priority 1
- `the Contact is a line feed, two spaces, "<text>", a tab and a space`
- `the Contact is made of the local part "<text>" and the host "<text>"`
- `the version in package.json is read by the test`
- `the node builds the User-Agent`
- `the value is "n8n-nodes-metno/" followed by that version, one space and "<text>"` (also with `the version`)
- `the value is "n8n-nodes-metno/" followed by the version, one space, "<text>", "@" and "<text>"`
- `with version 0.1.0 the value is exactly "<text>"`
- `the value contains no tab, no line feed and no trailing space`

`the Contact is "<text>"` is also used by `features/contact.feature`, whose own definition in `features/steps/contact.steps.mts` stores the text in a variable of that module. The issue gives this step text, so the steps here define it as well, with priority 1 so that the step is not ambiguous. The definition here stores the text, exactly as written, in the world property `contact` (a string). Until `features/steps/contact.steps.mts` drops its own definition of this text and reads `state.contact` instead, the scenarios in `features/contact.feature` that use this text fail.

## Not covered

Refusing an unusable Contact (ROA-7), and attaching the header to requests and to the credential test (ROA-8, ROA-7).
