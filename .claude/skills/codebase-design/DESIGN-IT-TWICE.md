# Design it twice

When an interface for a module to deepen is still open, sketch several before choosing one. Based on "Design It Twice" (Ousterhout): the first idea is seldom the best. It uses the words of [SKILL.md](SKILL.md): **module**, **interface**, **seam**, **adapter** and **leverage**.

## Process

### 1. Frame the problem

Write down, before any design:

- The constraints any new interface must meet, including those of `AGENTS.md` (no run-time dependencies, n8n's request helpers, nothing from the environment or the file system) and the requirement ids the module serves
- What it depends on, and of which kind (see [DEEPENING.md](DEEPENING.md))
- A rough code sketch that makes the constraints concrete. It is not a proposal

### 2. Sketch three designs, one after another

Write at least three interfaces that differ in kind, not in detail. Finish each before starting the next, and give each its own constraint:

- First: "Make the interface as small as possible: one to three entry points, each with as much leverage as it can carry."
- Second: "Make it as flexible as possible: many uses and room to extend."
- Third: "Make the most common caller's case trivial."

For each design, write:

1. The interface: types, functions, parameters, and also invariants, order of calls and ways it fails
2. An example of how a caller uses it, for instance from `execute()`
3. What the implementation hides behind the seam
4. How dependencies reach it, and which adapters there are (see [DEEPENING.md](DEEPENING.md))
5. The trade-offs: where leverage is high and where it is thin

Use the terms of the specification for domain names, and the terms of [SKILL.md](SKILL.md) for structure, in every design.

### 3. Compare and choose

Compare the designs in prose by **depth** (leverage at the interface), **locality** (where change gathers) and **seam placement**. Then choose. If parts of two designs combine well, take the combination. Record the choice, the designs set aside and the reason in the issue's file under `docs/decisions/`.
