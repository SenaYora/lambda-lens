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

| Concept   | Encoding                                                                                                                                                                                       | Decided    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Booleans  | Church (`λt.λf.t` / `λt.λf.f`)                                                                                                                                                                 | pending    |
| Numbers   | Signed integers as a pair of naturals `a−b`                                                                                                                                                    | 2026-08-19 |
| Lists     | Church right fold (`[a,b] = λc n. c a (c b n)`) — `map`/`filter`/`reduce` need no Y and the trace is shaped like the data; `TAIL`/indexing pay `PREDECESSOR`'s pair-trick, `HEAD NIL` diverges | 2026-08-20 |
| Recursion | Y combinator — normal order lets it terminate, and core's `WHILE` and `DIVIDE` already commit to it                                                                                            | 2026-08-20 |
| Strings   | List of 8-bit chars, a char being the list of its 8 bits MSB-first (Tromp's convention) — list operations work on strings unchanged; equality folds one operand into a matcher, no Y needed    | 2026-08-20 |

### Operator decisions (JavaScript)

- `==` / `!=` are rejected — coercing equality has no honest encoding; the
  diagnostic points at `===` / `!==`.
- `===` / `!==` dispatch on the operands' inferred types _(2026-08-20)_: the
  integers' `EQUALS` or the booleans' XNOR `EQUALS`, chosen by type unification
  over the IR (Hindley-Milner style, no generalization). Literals and operator
  signatures seed the types and unification propagates them through bindings,
  calls and `if`s, so a call site types the parameters of the function it calls
  — `const f = (a, b) => a === b; f(1, 2)` works. Runtime dispatch is impossible
  in the untyped calculus: `FALSE` and `ZERO` are the same term. Rejected:
  number vs boolean ("always false; write false"), functions (reference equality
  has no encoding), operands no use ever pins down, and one function whose `===`
  is used at two different types (a single emitted term cannot be two
  equalities).
- `!` / `&&` / `||` dispatch on the operands' inferred type like `===`
  _(2026-08-20)_: boolean operands keep NOT / AND / OR; integer operands rewrite
  to truthiness forms that preserve JS's exact value semantics — `!n` is
  IS_ZERO, and `a && b` / `a || b` answer one of their operands (`5 && 3` is 3,
  not `true`). Rejected: mixed number/boolean operands (`5 && true` is sometimes
  a number, sometimes a boolean — one term cannot return both), functions
  (always truthy, so the result is a constant; the diagnostic says which operand
  to write instead), and operands no use ever pins down. A number as an `if`
  condition stays rejected — the coercion stops at the operators, where the
  emitted term is exact.
- Unification also rejects type conflicts JS resolves by coercion — `1 + true`,
  a number as a condition — which the encodings would otherwise turn into silent
  garbage. There is no occurs check: self-application and hand-written
  fixed-point combinators are legal untyped terms and still transpile.
- `/` is integer division _(2026-08-20)_: floor on naturals, truncation toward
  zero on integers (`17 / 2` is 8, `-7 / 2` is -3). Caveat: JS would answer 8.5
  — dropping the fraction is the price of staying in the integers.
- `%` matches JS exactly on integers: the remainder takes the dividend's sign,
  so `p === q * (p / q) + (p % q)` holds.
- Division by zero diverges — the reducer reports `budget-exhausted`. JS's
  `Infinity` / `NaN` have no encoding, and divergence is the calculus's honest
  "no answer".
- `**` is kept with a caveat: core `EXPONENT` answers 1 for a negative exponent
  where JS produces a fraction.
