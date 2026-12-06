---
name: domain-modeling
description: Build and sharpen the domain model of the package while designing. Use when the words for MET products, resources, operations, output fields or errors are unclear or in conflict, when the specification and the code seem to disagree, or when a design choice has to be recorded for an issue.
---

# Domain modelling

Build and sharpen the model of the domain while designing: question terms, invent edge cases, and write the decisions down the moment they settle. Reading the specification for its words is a habit any task has. This skill is for when the model is being changed or pinned down, not only used.

## Where the model lives here

```
/
├── AGENTS.md                    <- rules for every change
├── docs/
│   ├── specification.md         <- what the package does, in the domain's words
│   ├── requirements.md          <- each rule with an id such as R-CO-01 and its source
│   ├── decisions.md             <- entries 1 to 33, closed to new entries
│   └── decisions/
│       └── <issue-key>.md       <- the design choices of one issue
└── test/fixtures/               <- what MET actually answers, with headers
```

The specification and the requirements are the glossary of this project. They are protected and are not edited in a change. MET's own documentation and the recorded responses under `test/fixtures/` are the evidence for what the API does.

The repository has no separate glossary file and none is created.

## While designing

### Hold terms against the specification

When the issue, a test or the code uses a term that conflicts with the specification, name the conflict at once and settle which meaning holds. For instance, if the specification named an output Simplified and a function called it compact, the question is which name the parameters show. The specification wins where it is more specific, as `AGENTS.md` says.

### Sharpen vague words

Where a word is vague or carries two meanings, choose the precise term the specification uses. "Time" can be MET's `time` field of a forecast step, the `fetchedAt` of a source block or the `Expires` header. Those are different things, and the code names them apart.

### Test the model with concrete cases

When relationships between concepts are in question, test them against specific cases that probe the edges. What does an item carry after a `304 Not Modified`? After a `203` that says the product is deprecated? For a location at sea, or exactly at a four-decimal boundary? Look for a recorded response that shows the case before reasoning about it.

### Check the code against the model

When a statement about how something works is made, check whether the code and the recordings agree. Name a contradiction with both sides quoted: the requirement id and its text, and the file and line of the code or the recording that disagrees.

### Record decisions as they settle

When a design choice is made, write it into the issue's file under `docs/decisions/<issue-key>.md` right then, under a heading of its own with the reason. Create the file if the issue has none, in the shape the other files there have: a title naming the issue, the date, then one numbered heading for each choice. Add nothing to `docs/decisions.md`. A file is not rewritten once its change is merged. If a later issue reverses a choice, its own file says so and names the file and heading it reverses.

Record a choice when any of these holds:

1. **It is hard to reverse**: changing course later would cost real work, or change what users of the node see.
2. **It would surprise a reader without context**: someone will look at the code and ask why it was done this way.
3. **It came from a real trade-off**: there were genuine alternatives and one was taken for specific reasons.

Leave out what is obvious and easily undone. Keep the file about decisions: no implementation diary and no copy of the specification.

### When the specification itself seems wrong

If the specification or the requirements look wrong, or contradict a recorded response, do not change them and do not quietly code around them. Say so in the hand-over summary, with the requirement id and the evidence.

## Credit

Adapted from the `domain-modeling` skill of https://github.com/mattpocock/skills under the MIT licence. See `../LICENSE`.
