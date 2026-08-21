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
- `switch`, early `return` — early `return` done 2026-08-21, see the statement
  decisions below
- Strings as lists of encoded characters

## Tier 3 — effects _(speculative)_

- Mutation via store-passing or state monad
- Loops desugared to recursion — `while` and `if` statements done 2026-08-21,
  see the statement decisions below
- `async` / promises

Tier 3 may never ship. Do not treat it as planned work.

## Encoding decisions

Record each choice here as it's made, with the reason. An encoding change
ripples through the transpiler, the test suite, and the diagram's readability.

| Concept   | Encoding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Decided    |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Booleans  | Church (`λt.λf.t` / `λt.λf.f`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | pending    |
| Numbers   | Signed integers as a pair of naturals `a−b`; narrowed to bare Church naturals wherever nothing signed reaches them — a negative literal, `-` or unary negation widens its whole value flow to integers (natural monus would answer 0 where JS answers -1), decided per flow by the same type unification that dispatches operators. Narrowing applies in **compact mode** only; normal mode encodes every number flow in the widest available representation — see `docs/modes.md` (narrowing 2026-08-21, modes 2026-08-21) | 2026-08-19 |
| Lists     | Church right fold (`[a,b] = λc n. c a (c b n)`) — `map`/`filter`/`reduce` need no Y and the trace is shaped like the data; `TAIL`/indexing pay `PREDECESSOR`'s pair-trick, `HEAD NIL` diverges                                                                                                                                                                                                                                                                                                                              | 2026-08-20 |
| Recursion | Y combinator — normal order lets it terminate, and core's `WHILE` and `DIVIDE` already commit to it                                                                                                                                                                                                                                                                                                                                                                                                                         | 2026-08-20 |
| Strings   | List of 8-bit chars, a char being the list of its 8 bits MSB-first (Tromp's convention) — list operations work on strings unchanged; equality folds one operand into a matcher, no Y needed                                                                                                                                                                                                                                                                                                                                 | 2026-08-20 |
| Objects   | Self-application (Abadi–Cardelli, untyped ς-calculus): an object is the selector tuple of its pre-methods `λs. s m₀ … m_{w−1}`, each `λself. body`, a field being a pre-method that ignores self; access is `o.i = o selᵢ o`, so `this` needs no Y and functional update gets late binding for free. Slots are positional — field names and widths resolve at transpile time                                                                                                                                                | 2026-08-20 |

### Planned — transpile-time boxing for dynamic values _(deferred, no tier)_

Decided in principle 2026-08-20, not scheduled. When mixed-type dynamic data is
worth supporting (heterogeneous `obj[k]`, JS coercion semantics), it will be a
**transpiler pass** that wraps values as `PAIR tag payload` — never tagged core
encodings. Core stays untagged and contributes only `PAIR` and the tag terms;
the tag universe (number / boolean / string / function / undefined) is
JavaScript's `typeof` universe, a language fact, so it lives in the transpiler.

Mechanics:

- `Boxed` becomes a real type in the transpiler's IR. Unification propagates
  boxedness like any type; where a bare value meets a boxed context the pass
  inserts the box statically (the tag is known at transpile time, so the boxed
  value is built directly — no reduction steps spent). Bare encodings remain the
  default everywhere else: boxing is selective, only values flowing into
  mixed/dynamic contexts pay.
- Every operator that accepts boxed operands needs a hand-built tag-dispatching
  term. Unboxing happens only inside those terms, never bare — an unchecked
  `SECOND` on a boxed value is exactly the silent garbage unification exists to
  prevent.
- Display-time narrowing reads the tag first, then recurses into the payload.

Implications — several current rejections become valid programs for **boxed
operands** (the static rejections below stay in force for bare ones):

- `+` gains JS coercion: `true + 1` reduces to `2` (booleans coerce to 0/1 by
  tag dispatch). String operands mean `+` must also dispatch to concatenation,
  as in JS.
- `==` becomes encodable — the tag makes the coercion table implementable, so
  the "no honest encoding" rejection is superseded where boxes flow.
- `===` on operands with different tags stops being a transpile error and
  reduces to `FALSE` without comparing payloads, matching JS.
- Truthiness dispatches on the tag: `!`, `&&`, `||` and `if` conditions accept
  boxed values of any tag, including numbers as conditions.
- `typeof` becomes implementable (read the tag).
- `undefined` becomes encodable as its own tag, so `obj[k]` on a missing key can
  return boxed `undefined` instead of diverging.

Limits that boxing does **not** lift:

- `===` between two functions is still reference equality, which has no encoding
  — the function tag answers `FALSE` against other tags but must reject (or
  diverge) against itself.
- NaN / Infinity / fractions still have no encoding: `fn + 1`, `true / false`
  and friends still reject or diverge rather than produce JS's `NaN`.

Costs: every boxed value carries one extra pair layer in the diagram, and every
dispatching operator adds tag-branch plumbing to the trace — the reason boxing
stays selective rather than becoming the uniform representation.

### Statement decisions (JavaScript) _(2026-08-21)_

`while` transpiles to core's `WHILE` (Y-based). The variables the body assigns
are the loop state: one variable rides bare, several ride as a record object
(the self-application encoding above, accessed positionally). The condition and
body become functions of that state and the statements after the loop are
rebound to what the loop returns; nested `while` loops thread outer state
through both. State typing is loop-invariant — a variable keeps one type across
iterations.

`if` / `else if` / `else` statements are the same state update without the
combinator: the variables the branches assign are rebound from an `IF` whose
branches each end by producing the state; a missing `else` is the identity
update. A branch that assigns nothing on both sides rejects — the statement has
no effect.

Early `return` inside an `if` _(2026-08-21)_ desugars by shape, so the
continuation is never written out more than once. Both branches always return: a
plain `IF` of the two branch bodies — nothing may follow. One branch always
returns, the other never: the code after the `if` becomes the non-returning side
(a guard is _literally_ its ternary). A branch that only sometimes returns: the
code after the `if` is bound once as a join `λstate…. rest` (`#join`);
fall-through paths call it with their current state, returning paths yield the
function's answer directly — sharing instead of the exponential inlining naive
continuation-duplication would cost. A function body must return on every path;
code after a fully-returning `if` is unreachable and rejects. `return` inside a
`while` body stays rejected — the escape would have to cross the `WHILE`
combinator (tagged loop state or full CPS), which is not worth the trace noise.

What came with it:

- `let` declarations, and assignment statements desugared to rebinding — in
  straight-line code rebinding the continuation _is_ the mutation. `=`, the
  binary compound forms (`+=` … `**=`, `&&=`, `||=`) and statement-position
  `++`/`--` are covered; an assignment as an expression, and `var`, stay
  rejected.
- Assignment targets only a `let` of the same function scope. `const`,
  parameters, function declarations and lets of enclosing functions reject —
  substitution has no channel back across a function boundary.
- A function capturing a variable that is assigned later in its scope (a loop
  body counts wholesale — the next iteration runs "later") is rejected:
  JavaScript's closure would see the mutation, the emitted term would keep the
  value it closed over. Capture after the last assignment is fine.
- Inside a loop body or if branch: `let`/`const` are block locals (per iteration
  in a loop), and `while` and `if` nest freely. `break` and `continue` reject;
  `return` rejects in loop bodies only.
- A body that assigns no variable rejects — the loop can never progress — and a
  `while` in tail position rejects like any binding: the program still needs a
  result expression.

Cost: normal order re-derives the unreduced state chain at every condition
check, so per-iteration work compounds — countdown loops stay cheap, loops whose
body divides (`/`, `%` are Y-loops themselves) grow steeply with the iteration
count. Consistent with the non-goal: the trace is the product, not throughput.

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

### Object decisions (JavaScript) _(2026-08-20)_

Object literals, static field access and shorthand methods transpile; the
encoding is the self-application row above. The rules:

- **Shapes are transpile-time facts.** Every `.name` is resolved to a slot
  (index, width) by the same type unification that dispatches operators; an
  object's shape is a closed record type, so two shapes unify only if they have
  exactly the same property set — one function used at `{ x }` and `{ x, y }` is
  rejected, like one `===` used at two types. Access on a value no literal ever
  shapes, and access to a property the shape lacks, are rejected with the shape
  named.
- **Slot order is canonical**: property names sorted (code-unit order), not
  source order — so `{ x: 1, y: 2 }` and `{ y: 2, x: 1 }` are the same layout
  and interchange freely.
- **`this` binds only in a shorthand method** (`m(a) { … }`), desugared as the
  pre-method's own parameter; an arrow property keeps the enclosing method's
  `this`, JS's lexical rule for free. `this` outside any method is rejected.
- **Zero-parameter methods are rejected** (as zero-parameter functions are
  everywhere). With ≥1 parameter, `o.m` is the method with `this` already bound
  and `o.m(x)` matches JS exactly. Caveat: extracting a method
  (`const g = o.m; g(1)`) also keeps `this` bound, where JS would lose it and
  throw — the working JS program matches, the crashing one gets a value.
- **Rejected with diagnostics**: computed access `o[k]` (names must be static),
  object spread, getters/setters, duplicate keys, non-identifier keys, optional
  chaining, `===` on objects (reference equality has no encoding) and objects as
  `&&` / `||` / `!` operands or conditions (an object is always truthy — write
  the answer directly).
