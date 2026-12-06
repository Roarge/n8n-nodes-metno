---
name: tdd
description: Test-driven development in this repository. Use when building a feature or fixing a bug test first, when writing tests for an issue, when deciding where a test belongs, or when an issue's frozen acceptance tests have to be made to pass.
---

# Test-driven development

The loop is red, then green. This skill is what makes that loop leave tests worth keeping: what a good test is, where tests go here, the anti-patterns, and the rules of the loop. Read it before the first cycle and keep to it during each one.

Before writing anything, read `AGENTS.md` (the rules for every change), `docs/specification.md` and `docs/requirements.md` for the behaviour and its requirement ids, and the issue's file under `docs/decisions/` if it has one. Test names and the words in them follow the specification's terms.

## What a good test is

A test checks behaviour through a public interface, not how the code is built inside. The code may change completely and the test should not have to. A good test reads like a line of the specification: "Forecast items carry source.expires from the Expires header" says what the node does, and it survives a refactor because it does not care about structure.

[tests.md](tests.md) has examples and [mocking.md](mocking.md) says what may be replaced in a test.

## Seams: where tests go

A **seam** is the public place where a test watches behaviour without reaching inside. Tests live at seams, never against internals. In this package the main seam is the node itself: run `execute()` with parameters, a credential and a recorded MET response, and look at the items it returns. Smaller seams are the exported functions of a module under `nodes/` whose behaviour the specification names on its own, such as rounding coordinates or building the User-Agent.

**Settle the seams before the first test.** Write down which seams the change is tested at, each with one line on what a test there catches and what it misses, and record the choice in the issue's file under `docs/decisions/`. No test is written at a seam that is not on that list. Not everything can be tested, and choosing the seams first puts the effort on the paths that matter.

When the shape of the interface itself is in doubt (how deep the module is, where the seam belongs, what it should expose), load the `codebase-design` skill for the vocabulary. It is a reference to consult, not a procedure to run.

## Where tests live here

- Unit tests: `test/**/*.test.mts`, beside the behaviour they check. Use the `.mts` extension, and import TypeScript files with their extension.
- Recorded API responses: `test/fixtures/`. They are read, never changed or added to. Data made up for a test goes beside the test.
- Acceptance tests: `test/acceptance/<issue-key>/`. They are written before the implementation, by someone else, and are frozen at the newest `tests/<issue-key>/v<n>` tag. An implementation never edits, adds, renames or deletes anything there.
- Feature files and step files belong only in `test/acceptance/<issue-key>/`. Nothing under `features/` is changed.

Tests never call the live API. A guard loaded into every test fails any test that tries.

## Working with frozen acceptance tests

The acceptance tests say what the issue must deliver. Run them first and watch them fail for the reason the issue describes, not for a missing import or a typo. They are the outer loop: each red-to-green cycle of your own unit tests moves one of them closer to green.

If an acceptance test looks wrong, say so in the hand-over summary with the reason. Do not change it, and do not shape the code around a mistake in it.

## Anti-patterns

- **Coupled to the implementation**: mocks the module's own collaborators, tests private functions, or checks through a side channel instead of the returned items. The sign: the test breaks on a refactor although behaviour did not change.
- **Tautological**: the expected value is computed the way the code computes it (`expect(round4(x)).toBe(Math.round(x * 1e4) / 1e4)`), so the test passes by construction and can never disagree with the code. Expected values come from an independent source: a literal worked out by hand, a value in a recorded response, or the specification.
- **Horizontal slices**: all the tests first, then all the code. A batch of tests checks imagined behaviour and fixes the test structure before the implementation is understood. Work in **vertical slices**: one test, then the code for it, then the next, each test a tracer that responds to what the last cycle taught.
- **Weakened checks**: a test that is skipped, focused, marked todo or expected to fail, or made conditional, fails the run and the pull request check. Fix the behaviour instead.

## Rules of the loop

- **Red before green.** Write the failing test first, see it fail, then write only enough code to pass it. Do not anticipate later tests or add features nobody asked for.
- **One slice at a time.** One seam, one test, one minimal change per cycle.
- **Refactoring is not part of the loop.** It belongs to review (see the `code-review` skill), once the tests are green.
- **Finish with `npm run check`.** It runs lint, type check, build and every test, and a change is not done until it passes.

## Credit

Adapted from the `tdd` skill of https://github.com/mattpocock/skills under the MIT licence. See `../LICENSE`.
