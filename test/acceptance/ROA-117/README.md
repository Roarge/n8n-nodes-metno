# ROA-117 acceptance tests: codex files and light and dark icons for the nodes and the credential

Files:

- `release.feature` with `release.steps.mts`: the scenarios of criteria 1 to 5, as the issue gives them, each with a comment naming its criterion. Every step is defined in `release.steps.mts`.
- `before-change.test.mts`: criterion 6. One unit test for each of the scenarios of criteria 1, 2, 3 and 5. Each makes the same checks as its scenario.
- `checks.mts`: the building, reading and checks the two share. It is not a test file.

The tests import nothing from `nodes/` or `credentials/` and need no exported name there. They read the built package as n8n does.

## The built package

- Each test file runs `npm run build` once, in a fresh copy of the repository in a temporary directory (everything but `.git`, `node_modules` and `dist`, with `node_modules` linked to the repository's). "The built package" is that copy's `dist/`. `NODE_ENV` and the `VITEST*` variables are removed from the environment of the build. The build must exit with 0.
- The listed files are the entries of `n8n.nodes` and `n8n.credentials` in `package.json`, each a path that starts with `dist/` and ends in `.node.js` or `.credentials.js`. Both lists must be non-empty.
- A listed file is loaded with Node's `require`, and its class named as the file without `.node.js` or `.credentials.js` (such as `MetNorwayWeather`) is created with `new`, without arguments.

## What each criterion checks

- 1: for every listed node, the codex file is the built node file with `.node.json` in place of `.node.js`, such as `dist/nodes/MetNorwayWeather/MetNorwayWeather.node.json`. It must exist, parse as JSON, and have a `categories` array that, sorted, equals `["Miscellaneous", "Utility"]`. Its other fields are not read. `tsc` copies a `.json` file under `nodes/` into `dist/`, so `nodes/<dir>/<Name>.node.json` is enough.
- 2: the icon is `description.icon` of a node and the `icon` field of the credential. It must be an object with `light` and `dark`, each a string starting with `file:`. The rest of each is resolved from the directory of the built file, as n8n does. Each must end in `.svg`, lie inside `dist/`, and be a file that exists. `light` and `dark` must resolve to different paths and the two files must differ in content. In each file, after an optional byte-order mark, XML declaration, comments and doctype, the root element must be `svg`. If it has a `viewBox`, its third and fourth numbers must be equal. Without a `viewBox`, its `width` and `height` must both be present and equal (same number, same unit).
- 3: `npm run lint` runs from the top of the repository, without `NODE_ENV` and `VITEST*`. It must end without a signal and with status 0 or 1. Once colour codes are removed, no line of its output may contain `@n8n/community-nodes/icon-prefer-themed-variants`.
- 4: left to review. The steps only check that the light and dark icon files of every listed node and the credential can be read as in criterion 2.
- 5: the texts are `name` of `package.json` and `description.name` and `description.displayName` of each listed node, `name` and `displayName` of each listed credential, all read from the built package. Each must be a string. A text is split into words at anything but letters and digits and at camel case (`metYrWeather` gives `met`, `Yr`, `Weather`). No word may equal `Yr` in any letter case. Letters `yr` inside a longer word, as in `Storyrunner`, do not count.
- 6: the unit tests of `before-change.test.mts` make the same checks. Those of criteria 1, 2 and 3 fail on the code before the change. The acceptance tests of earlier issues are their own files and run unchanged.

Icon file names, their colours and the codex file's other fields are yours to choose.
