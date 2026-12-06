---
name: resolving-conflicts
description: Settling the files a merge left in conflict in this repository. Use when a merge has stopped with conflict marks in some files and both sides' work has to be kept.
---

# Resolving conflicts

A conflict is two changes that each had a reason. The work is to keep both reasons, not to make the marks go away. A file can be free of marks, compile, and still have lost a change somebody made on purpose. Settle a file only once you know why each side changed it.

## 1. Read why each side exists

Before you touch a hunk, find out what each side set out to do.

- The commits. `git log --oneline <merge base>..<side>` for each side, and `git show <commit>` for the commits that touched the file in conflict. The subject and the body say what the change was for.
- The issue. A branch here belongs to an issue, and its key is in the branch name, the commit subjects and `docs/decisions/<issue key>.md`. The issue's criteria and the decisions file say what the change had to do and what it chose.
- The agreed tests. `test/acceptance/<issue key>/` holds the tests the change has to pass, and they are frozen. A side that made them pass did so through the lines now in conflict. Keep what they need.
- The specification. `docs/specification.md` and `docs/requirements.md` decide between two readings when the commits do not.

Write down, for each file, one sentence per side: what that side wanted from these lines.

## 2. Settle each hunk

- Where the two intents fit together, keep both. Two entries added at the same place both stay, two parameters added to one list both stay, and a renamed function on one side with a new call on the other becomes the new call under the new name.
- Where they cannot both hold, keep the side that the goal of the merge needs, and name what you dropped and why in your summary. A side's change is replaced only by the other side's change to the same thing, never by something new.
- Invent nothing that is on neither side. A conflict is no place for a fix, a refactor or a third design. If something outside the hunks looks wrong, say so in your summary and leave it.
- Compare each side with the common lines between the marks, not only with each other. What a side removed counts as much as what it added.
- Remove every mark line, and check that none is left with `git diff --check` and a search for the marks.

## 3. Check before you commit

Run `npm run check` and read its output. A merge is where code is easiest to get that suits both branches and passes the tests of neither. When it fails, find which side's intent the failure belongs to and settle that hunk again. Only then commit, with a plain message.

## Never abort

Do not abort the merge, reset it or start it again. The merge is to happen, and stopping it throws away the settling done so far and leaves the same conflict for the next attempt. When a hunk cannot be settled without a change you may not make, settle the rest, commit, and say exactly which hunk and why in your summary.

## It went well if

- Your summary names, for each file, what each side wanted and how both were kept, or what was dropped and why.
- Nothing in the result is on neither side.
- `npm run check` passed before the commit, not after.
- No mark is left, and the merge is committed.
