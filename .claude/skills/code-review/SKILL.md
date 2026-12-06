---
name: code-review
description: Review the changes since a fixed point (a commit, a branch, a tag or the merge base with main) along two axes in turn, Standards (does the code follow this repository's documented rules?) and Spec (does it do what the issue and the specification ask?), and report them side by side. Use when reviewing a branch, a pull request or work in progress, or when asked to review since a given point.
---

A review in two axes of the diff between `HEAD` and a fixed point:

- **Standards**: does the code follow the rules this repository documents?
- **Spec**: does the code do what the issue and the specification ask?

The two axes are reviewed **one after the other**, each finished and written down before the next starts, so that one does not colour the other. Then the two reports are put side by side.

## Process

### 1. Pin the fixed point

Use the fixed point given: a commit, a branch, a tag such as `tests/<issue-key>/v<n>`, or `main`. When none is given, use the merge base with `main`.

Take the diff once with `git diff <fixed-point>...HEAD` (three dots, so it is compared with the merge base) and the commits with `git log <fixed-point>..HEAD --oneline`.

Check first that the fixed point resolves (`git rev-parse <fixed-point>`) and that the diff is not empty. A bad ref or an empty diff stops the review here.

### 2. Find the spec

Look for what the change was meant to do, in this order:

1. The issue key in the branch name (`issue/<issue-key>-<slug>`) or in the commit messages, and the issue text if it was given with the task.
2. The acceptance tests in `test/acceptance/<issue-key>/`, which are the agreed statement of what the issue must deliver.
3. The requirement ids the issue names, read in `docs/requirements.md` and `docs/specification.md`.
4. The issue's file under `docs/decisions/`, for choices made on the way.

If no spec can be found, the Spec axis is skipped and the report says "no spec available". Requirements are never invented.

### 3. Find the standards

The standards of this repository are, at least:

- `AGENTS.md`: the n8n rules that constrain the code, the MET Norway rules the node must make users follow, how to work, where tests go, the protected paths and what done means.
- `CONTRIBUTING.md`.
- `docs/specification.md` and `docs/requirements.md`, where they say how something must be built.
- The `n8n-node-practice` skill, for n8n's own conventions for community nodes.

Anything the tooling already enforces (`npm run lint`, the type check, the pull request check) is left to the tooling.

On top of what the repository documents, the Standards axis always carries the **smell baseline** below: a fixed set of code smells from Fowler's _Refactoring_ (chapter 3), which applies even where nothing is documented. Two rules bind it:

- **The repository wins.** A documented rule always overrides the baseline. Where it endorses something the baseline would flag, the smell is dropped.
- **Always a judgement.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation.

Each smell reads *what it is*, then *how to fix it*. Match them against the diff:

- **Mysterious Name**: a function, variable or type whose name does not say what it does or holds. Rename it. If no honest name comes, the design is unclear.
- **Duplicated Code**: the same logic appears in more than one hunk or file of the change. Extract the shared shape and call it from both.
- **Feature Envy**: a function that reaches into another module's data more than its own. Move it to the data it envies.
- **Data Clumps**: the same few fields or parameters keep travelling together. Bundle them into one type and pass that.
- **Primitive Obsession**: a number or string standing in for a domain concept that deserves its own type. Give the concept a small type of its own.
- **Repeated Switches**: the same `switch` or `if` chain on the same value recurs across the change. Replace it with one map both places share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files. Gather what changes together into one module.
- **Divergent Change**: one file is edited for several unrelated reasons. Split it so each module changes for one reason.
- **Speculative Generality**: abstractions, parameters or hooks for needs the spec does not have. Delete them, and inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller should not depend on. Hide the walk behind one function on the first object.
- **Middle Man**: a module or function that mostly passes calls on. Cut it and call the real target.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. Drop the inheritance and compose instead.

### 4. Review the Standards axis

With the diff, the commit list, the standards from step 3 and the smell baseline in front of you, write the Standards report. For each file or hunk where it applies, give:

- (a) every place the diff breaks a documented rule, citing the file and the rule
- (b) any baseline smell found, named, with the hunk quoted

Separate hard violations from judgement calls. A breach of a documented rule can be hard. A baseline smell is always a judgement call, and a documented rule overrides it. Keep the report under 400 words. Write it down in full before going on.

### 5. Review the Spec axis

Start afresh from the diff, the commit list and the spec from step 2. Do not reread the Standards report while doing this. Write the Spec report:

- (a) what the spec asks for that is missing or partial
- (b) behaviour in the diff that was not asked for (scope creep)
- (c) what looks implemented but where the implementation looks wrong

Quote the spec line, the requirement id or the acceptance scenario for each finding. Also note any change under `test/acceptance/`, `test/fixtures/` or another protected path, which the pull request check will refuse. Keep the report under 400 words.

If there is no spec, write "no spec available" and skip this step.

### 6. Put them side by side

Give the two reports under `## Standards` and `## Spec`, as written. Do **not** merge them or rerank the findings across them, because the two axes are kept apart on purpose (see below).

End with one line: the number of findings on each axis, and the worst issue *within each axis*, if any. Do not pick one winner across both axes.

## Why two axes

A change can pass one axis and fail the other:

- Code that keeps every rule but does the wrong thing: **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the repository's rules: **Spec pass, Standards fail.**

Reporting them apart stops one axis from hiding the other.

## Credit

Adapted from the `code-review` skill of https://github.com/mattpocock/skills under the MIT licence. See `../LICENSE`.
