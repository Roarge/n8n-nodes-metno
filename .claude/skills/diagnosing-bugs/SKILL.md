---
name: diagnosing-bugs
description: A diagnosis loop for hard bugs and slow code. Use when something in the package is broken, throws, fails a test or `npm run check`, or has become slow, and the cause is not obvious.
---

# Diagnosing bugs

A discipline for hard bugs. Skip a phase only with a stated reason.

Before exploring the code, read `AGENTS.md`, the parts of `docs/specification.md` and `docs/requirements.md` that cover the behaviour, and the files under `docs/decisions/` for the area.

## Redact

This loop shows commands, output and captured data. **Redact every secret first**, writing `<REDACTED>` in its place. A credential belongs in a test's own made-up data, never in output. Quote only the lines that carry the signal.

## Phase 1: build a feedback loop

**This is the skill.** The rest is mechanical. With a **tight** pass or fail signal that goes red on *this* bug, the cause will be found: bisection, hypotheses and instrumentation all only consume it. Without one, no amount of reading the code will do.

Spend most of the effort here, and do not give up early.

### Ways to build one, roughly in this order

1. **A failing test** at whatever seam reaches the bug: a Vitest test that runs the node, or one exported function, with the recorded response that shows the problem. `npx vitest run <file> -t "<name>"` runs one test.
2. **A recorded response played through the code path.** The responses under `test/fixtures/` hold what MET sent, with headers in `.meta.json`. Serve one to the node in a test, exactly as the existing tests do.
3. **A throwaway harness.** A small script under a temporary folder that calls one function with one input and prints the result. Delete it before finishing.
4. **A property loop.** If the bug is "sometimes the wrong output", run many generated inputs (coordinates near a rounding boundary, times around midnight UTC) and look for the failing shape.
5. **A bisection harness.** If the bug appeared between two known commits, automate "check out, run the test, report" and use `git bisect run`.
6. **A differential loop.** Run the same input through the old and the new version, or through Simplified and Raw output, and compare.

Tests never reach the live API, and the network guard fails any test that tries. A loop that needs the live API is not available here. Say so instead of building one.

### Tighten the loop

Treat the loop as a product. Once there is *a* loop, make it better:

- Faster: run one test file, skip unrelated set-up.
- Sharper: assert on the exact symptom, not "did not throw".
- More deterministic: pin the clock, fix any random input, use one recording.

A flaky loop of thirty seconds is barely better than none. A deterministic loop of two seconds is a strong tool.

### Bugs that do not always happen

The goal is a higher rate of reproduction, not a perfect one. Repeat the trigger many times and narrow the timing. A bug that shows half the time can be debugged. One in a hundred cannot, so raise the rate first.

### When no loop can be built

Stop and say so plainly in the hand-over summary. List what was tried and what would be needed: a recording of the response that shows the bug, or a precise description of the input. Do **not** go on to guess at causes without a loop.

### Done when the loop is tight and can go red

Phase 1 is done when there is **one command**, already run at least once with its output shown, that is:

- [ ] **Able to go red**: it drives the real code path and checks the exact symptom, so it fails on this bug and passes once it is fixed.
- [ ] **Deterministic**: the same verdict every run.
- [ ] **Fast**: seconds, not minutes.
- [ ] **Unattended**: it runs without anyone at the keyboard.

Reading code to build a theory before this command exists is the exact failure this skill prevents. No command, no Phase 2.

## Phase 2: reproduce and minimise

Run the loop and watch it go red.

Confirm:

- [ ] The loop shows the failure described, not a different one nearby. The wrong bug gives the wrong fix.
- [ ] The failure repeats across runs, or at a rate high enough to work with.
- [ ] The exact symptom is captured (error message, wrong field, timing), so later phases can show it is gone.

### Minimise

Once it is red, cut the case down to the smallest one that still fails. Remove parameters, items, fields of the recording and steps **one at a time**, run the loop after each cut, and keep only what the failure needs. A recording is never edited in place: copy the part that matters into test data beside the test.

A minimal case shrinks the room for hypotheses and becomes the regression test in Phase 5.

Done when **every remaining element is needed**: removing any one makes the loop pass.

## Phase 3: hypothesise

Write **three to five ranked hypotheses** before testing any. A single hypothesis anchors on the first plausible idea.

Each must be **falsifiable**, with the prediction it makes:

> "If <X> is the cause, then <changing Y> will make the bug disappear, and <changing Z> will make it worse."

A hypothesis without a prediction is a hunch. Sharpen it or drop it.

Write the ranked list down before testing, so the hand-over summary can say which was right.

## Phase 4: instrument

Each probe maps to one prediction from Phase 3. **Change one thing at a time.**

Preferred tools:

1. **The debugger or a REPL**, where the environment allows. One breakpoint beats ten log lines.
2. **Targeted logs** at the points that tell hypotheses apart.
3. Never "log everything and search".

**Tag every debug log** with a unique prefix, for example `[DEBUG-a4f2]`, so one search removes them all at the end. Node code must not keep any logging that reads the environment or writes files.

**For slow code**, logs usually mislead. Measure a baseline first (a timing loop or the profiler), then bisect. Measure first, fix second.

## Phase 5: fix and regression test

Write the regression test **before the fix**, but only where there is a **correct seam** for it.

A correct seam lets the test exercise the **real pattern** of the bug as it happens at the call site. If the only seam available is too shallow (a test of one helper when the bug needs the whole node run), a regression test there gives false confidence.

**If there is no correct seam, that is a finding.** Say so in the issue's file under `docs/decisions/` and in the hand-over summary.

With a correct seam:

1. Turn the minimised case into a failing test there.
2. Watch it fail.
3. Apply the fix.
4. Watch it pass.
5. Run the Phase 1 loop on the original, unminimised case.

A frozen acceptance test that seems to encode the bug is not changed. Say so in the hand-over summary.

## Phase 6: clean up

Before calling it done:

- [ ] The original case no longer fails (run the Phase 1 loop)
- [ ] The regression test passes, or the missing seam is written down
- [ ] Every `[DEBUG-...]` line is gone (search for the prefix)
- [ ] Throwaway scripts are deleted
- [ ] `npm run check` passes
- [ ] The hypothesis that proved right is in the commit message or the hand-over summary, so the next person learns from it

## Credit

Adapted from the `diagnosing-bugs` skill of https://github.com/mattpocock/skills under the MIT licence. See `../LICENSE`.
