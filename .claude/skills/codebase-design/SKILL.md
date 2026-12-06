---
name: codebase-design
description: Shared vocabulary for designing deep modules. Use when designing or improving a module's interface under nodes/ or credentials/, looking for a module to deepen, deciding where a seam goes, making code easier to test or to find one's way in, or when another skill needs the deep-module vocabulary.
---

# Codebase design

Design **deep modules**: a lot of behaviour behind a small interface, placed at a clean seam and testable through that interface. Use these words and principles wherever code is designed or restructured. The aim is leverage for callers, locality for maintainers and easy testing for everyone.

In this package the code lives under `nodes/` and `credentials/`, in TypeScript, and everything the node and the credential share sits there too. The import check accepts only relative paths inside those folders, `package.json` at the top and `n8n-workflow`, so a module boundary is a file or a folder there, never a new package.

## Glossary

Use these terms as given. Do not swap in "component", "service", "API" or "boundary". Consistent words are the point.

**Module**: anything with an interface and an implementation. The scale does not matter: a function, a file under `nodes/MetNorwayWeather/`, or the node as a whole. _Avoid_: unit, component, service.

**Interface**: everything a caller must know to use the module correctly. That is the type signature, and also the invariants, the order calls must come in, the ways it fails, the configuration it needs and how fast it is. _Avoid_: API, signature (both name only the type-level surface).

**Implementation**: what is inside a module, its body of code. It differs from **adapter**: a thing can be a small adapter with a large implementation or a large adapter with a small one. Say "adapter" when the seam is the subject, and "implementation" otherwise.

**Depth**: leverage at the interface. How much behaviour a caller, or a test, can use for each unit of interface it has to learn. A module is **deep** when a lot of behaviour sits behind a small interface, and **shallow** when the interface is nearly as complex as the implementation.

**Seam** (Michael Feathers): a place where behaviour can be changed without editing in that place. It is the *location* of a module's interface. Where the seam goes is a design decision of its own, apart from what goes behind it. _Avoid_: boundary.

**Adapter**: a concrete thing that fills an interface at a seam. The word describes the role, not what is inside.

**Leverage**: what callers get from depth. More capability for each unit of interface learnt. One implementation pays back across every call site and every test.

**Locality**: what maintainers get from depth. Change, bugs, knowledge and verification gather in one place instead of spreading across callers. Fix it once and it is fixed everywhere.

## Deep and shallow

**Deep module**: a small interface over a lot of implementation.

```
+---------------------+
|  Small interface    |  <- few functions, simple parameters
+---------------------+
|                     |
|  Deep               |  <- complex logic hidden
|  implementation     |
+---------------------+
```

**Shallow module**: a large interface over little implementation. Avoid it.

```
+---------------------------------+
|        Large interface          |  <- many functions, complex parameters
+---------------------------------+
|  Thin implementation            |  <- only passes things on
+---------------------------------+
```

When designing an interface, ask:

- Can there be fewer functions?
- Can the parameters be simpler?
- Can more of the complexity move inside?

An example from this package: the rules for a MET response (status 203 and 304, `Expires`, `Last-Modified`, the source block on each item) are the same for every resource. A module that takes a response and gives the items with their source is deep. Repeating those steps in each resource's code makes every resource a shallow copy of the others.

## Principles

- **Depth belongs to the interface, not the implementation.** A deep module can be built from small parts that are easy to replace in its own tests. They are simply not part of its interface. A module can have **internal seams**, private to its implementation and used by its own tests, as well as the **external seam** at its interface.
- **The deletion test.** Imagine deleting the module. If the complexity vanishes, it only passed things on. If the complexity comes back in every caller, it was earning its place.
- **The interface is the test surface.** Callers and tests cross the same seam. If a test has to reach *past* the interface, the module probably has the wrong shape.
- **One adapter makes a hypothetical seam. Two make a real one.** Do not add a seam unless something actually varies across it. Here the second adapter is usually the stand-in a test uses for n8n's request helper or the clock.

## Designing for testing

Good interfaces make tests natural:

1. **Take dependencies in, do not create them.**

   ```typescript
   // Testable
   function itemsFrom(response: MetResponse, now: Date): INodeExecutionData[] {}

   // Hard to test
   function itemsFrom(response: MetResponse): INodeExecutionData[] {
   	const now = new Date();
   }
   ```

2. **Return results, do not cause side effects.**

   ```typescript
   // Testable
   function roundCoordinate(value: number): number {}

   // Hard to test
   function roundCoordinatesInPlace(parameters: Location): void {}
   ```

3. **Keep the surface small.** Fewer functions need fewer tests, and fewer parameters need less set-up.

## Relationships

- A **module** has exactly one **interface**, the surface it shows to callers and tests.
- **Depth** is a property of a **module**, measured against its **interface**.
- A **seam** is where a **module**'s **interface** lives.
- An **adapter** sits at a **seam** and fills the **interface**.
- **Depth** gives **leverage** to callers and **locality** to maintainers.

## Framings left out

- **Depth as the ratio of implementation lines to interface lines** (Ousterhout): it rewards padding the implementation. Depth as leverage is used instead.
- **"Interface" as the TypeScript `interface` keyword or a class's public methods**: too narrow. Here the interface is every fact a caller must know.
- **"Boundary"**: overloaded. Say **seam** or **interface**.

## Further

- **Deepening a cluster of modules given its dependencies**: [DEEPENING.md](DEEPENING.md), on kinds of dependency, seam discipline and replacing tests instead of layering them.
- **Trying other interfaces**: [DESIGN-IT-TWICE.md](DESIGN-IT-TWICE.md), on sketching the interface in several very different ways before choosing.

A design choice made with this vocabulary goes into the issue's file under `docs/decisions/`, with the reason.

## Credit

Adapted from the `codebase-design` skill of https://github.com/mattpocock/skills under the MIT licence. See `../LICENSE`.
