# Scope ladder — JavaScript coverage

Coverage grows one tier at a time. A tier is "done" when every construct in it
transpiles, reduces to a normal form on the test suite, and animates without
special-casing in the renderer.

**Rule: do not implement a construct from a later tier while an earlier tier is
incomplete.** If a request implies a later-tier feature, say which tier it
belongs to instead of quietly building it.

## Tier 0 — pure core _(current)_

- Arrow functions, single and curried
- Function application
- Variables and lexical scope
- Booleans, `if`/ternary
- Non-negative integers and arithmetic (Church-encoded)
- Comparison returning booleans
- Recursion via a fixed-point combinator

## Tier 1 — functional ES

- `const` / `let` bindings without reassignment (desugared to application)
- Function declarations and named recursion
- Pairs and tuples
- Lists (Church or Scott encoding — decide once, document in `packages/core`)
- Higher-order builtins: `map`, `filter`, `reduce`

## Tier 2 — data and control

- Objects as records, field access
- Destructuring
- Signed integers
- `switch`, early `return`
- Strings as lists of encoded characters

## Tier 3 — effects _(speculative)_

- Mutation via store-passing or state monad
- Loops desugared to recursion
- `async` / promises

Tier 3 may never ship. Do not treat it as planned work.

## Encoding decisions

Record each choice here as it's made, with the reason. An encoding change
ripples through the transpiler, the test suite, and the diagram's readability.

| Concept   | Encoding                       | Decided |
| --------- | ------------------------------ | ------- |
| Booleans  | Church (`λt.λf.t` / `λt.λf.f`) | pending |
| Numbers   | Church numerals                | pending |
| Lists     | TBD                            | pending |
| Recursion | Y or Z combinator              | pending |
