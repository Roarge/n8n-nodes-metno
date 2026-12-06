# Deepening

How to deepen a cluster of shallow modules safely, given what they depend on. It uses the words of [SKILL.md](SKILL.md): **module**, **interface**, **seam** and **adapter**.

## Kinds of dependency

Sort the dependencies of a candidate before deepening it. The kind decides how the deepened module is tested across its seam.

### 1. In-process

Pure computation and values in memory, with no I/O: rounding coordinates, simplifying a forecast, building a source block from headers. Always deepenable. Merge the modules and test through the new interface directly. No adapter is needed.

### 2. Supplied by n8n

What n8n hands the node: parameters, the credential and the request helpers on `this.helpers`. The node's tests already stand in for them. Take them in through the interface (or through `this` in `execute()`) so the deepened module can be run with the test's stand-in. The seam is n8n's own, and no new port is added.

### 3. True external

The MET API itself, which this project does not control. The deepened module reaches it only through n8n's request helper, and tests answer with recorded responses from `test/fixtures/`. Nothing in node code reaches the network any other way.

## Seam discipline

- **One adapter makes a hypothetical seam. Two make a real one.** Do not add a port unless at least two adapters are justified, usually the real one and a test's stand-in. A seam with one adapter is only indirection.
- **Internal seams and external seams.** A deep module can have internal seams, private to its implementation and used by its own tests, as well as the external seam at its interface. Do not expose internal seams through the interface only because tests use them.

## Testing: replace, do not layer

- Once tests at the deepened module's interface exist, the old unit tests of the shallow modules are waste. A change may replace them, but the pull request check refuses one that deletes or renames a test file. Where an old test file has to go, say so in the hand-over summary instead.
- Write new tests at the deepened module's interface. The **interface is the test surface**.
- Tests assert on what can be seen through the interface, not on internal state.
- Tests survive internal refactors, because they describe behaviour. A test that has to change when the implementation changes is testing past the interface.
- Acceptance tests under `test/acceptance/` are never touched, whatever the refactor.
