---
name: pr
description: Writing the description of a pull request in this repository, or the sketch and merge danger of a change handed over without one. Use when opening a pull request, when describing a change for a reviewer, or when a hand-over summary asks for a sketch and a merge danger.
---

# Pull request descriptions

A reviewer reads the description before the diff. It has three parts: a sketch of what the change does, the evidence that it works, and how dangerous it is to merge. Keep the prose short and use the words of `docs/specification.md` and `docs/requirements.md`: the operation, resource and field names a user of the node sees, and the requirement ids the issue names.

## The template

```markdown
## Summary

<one or two sentences, then a sketch: pseudocode, a call tree, a file tree or a diff>

## Evidence

- **Before:** <the acceptance test or command that failed, and how>
  **After:** <the same test or command passing>

## Merge Danger

**Door:** <one-way or two-way>

<optional: one line on why>

**Blast Radius:** <one word>

<optional: one line on what could break>
```

## Summary

Pick the smallest view that makes the change clear. One is usually enough, two at most.

- Logic or an algorithm as pseudocode:

```text
on(execute)
  if the response is 304
    return the stored items
  parse the body
  store it with its Last-Modified
```

- Control flow at run time as a call tree:

```text
execute
  buildRequest
    roundCoordinates
  sendWithCache
    readStore
  toItems
```

- Where files sit and what each owns, as a shallow file tree:

```text
nodes/MetNorwayWeather/
├── MetNorwayWeather.node.ts  # node description and execute
├── coordinates.ts            # rounding and checks of a position
└── errors.ts                 # what a failed request becomes
```

- A `diff` when the point is what changes in a shape that already exists. Match the diff to the topic:

```diff
 sendWithCache
   readStore
+  addIfModifiedSince
   send
-  toItems
+  on 304: storedItems
+  else: toItems
```

- The whole block when most of it is new, or when leaving lines out would hide the order:

```ts
function roundCoordinate(value: number): number {
  return Math.round(value * 10000) / 10000;
}
```

Place each sketch next to the sentence it supports. Keep only the calls, files, fields and states a reviewer needs for this change.

## Evidence

Evidence is what ran, not what was meant to run. The best is execution: the acceptance tests of the issue under `test/acceptance/<issue key>/` failing before the change and passing after it, by name, and `npm run check` passing. Say what each before-and-after shows. A screenshot is worth adding only when the change is visible in n8n's editor, such as a parameter's label or its options.

Do not claim a test passed that was not run, or that the live API was called when the checks run without a network.

## Merge Danger

**Door.** A two-way door can be walked back: reverting the merge restores what was there, and nothing a user did in between is lost. A one-way door cannot, or not cheaply: a parameter renamed or removed that saved workflows use, a change to what is stored between executions, a credential's fields, or output fields that users' workflows read. In this package a change to a node's parameters or output shape is one-way for every workflow built on it, even when the code reverts cleanly.

**Blast radius.** One word for how far a fault would reach: `none` for documentation, `tests` for test code only, or the resource or area it touches, such as `forecast`, `caching`, `credentials` or `all` for code every request goes through. Add one line when the word is not enough, naming what a user would notice.

## A change handed over without a pull request

When your task asks you to hand over a summary and a pull request is written from it, end the summary with the two parts below, in this form and in this order.

````markdown
### Sketch

```text
<the sketch, at most 40 lines>
```

### Merge danger

Door: two-way
<optional: one line on why>
Blast radius: forecast
<optional: one line on what could break>
````

- The sketch is one fenced block, marked `text` or `diff`.
- `Door:` is followed by `one-way` or `two-way`, and `Blast radius:` by one word of lower-case letters and hyphens.
- Each optional line is one sentence on a line of its own, directly after the line it explains.
- Evidence is not part of it. The checks that ran are reported from their own results.
