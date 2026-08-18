# De Bruijn syntax and the conversion boundary

`packages/core` keeps every term in two forms. The **named surface syntax**
(`NamedTerm`) is what people read and write: variables are identified by their
name. The **de Bruijn representation** (`Term`) is what the engine computes on:
variables have no name at all, only a number. This document explains how to read
that number and how the two conversions at the boundary work.

## Reading an index

A de Bruijn index counts how many lambdas sit between a variable occurrence and
the lambda that binds it. Index 0 is the innermost enclosing lambda, 1 the next
one out, and so on.

```
named            de Bruijn      reading
─────            ─────────      ───────
λx. x            λ. 0           0 hops out: bound by the nearest λ
λx. λy. x        λ. λ. 1        1 hop out: skips λy, bound by λx
λf. λx. f (f x)  λ. λ. 1 (1 0)  Church numeral two
```

Because the number _is_ the binding, two classic problems disappear:

- **Alpha-conversion is gone.** λx. x and λy. y are both λ. 0 — literally the
  same value. `alphaEquivalent` is plain structural equality on indices.
- **Capture-avoidance is gone from reduction.** Substitution never has to rename
  anything, because there are no names to clash.

It also maps directly onto Tromp diagrams, where a variable is drawn as a line
to its binder — an index is exactly "which horizontal lambda-bar this line
attaches to, counting inward".

### Binder hints

`Lam` still stores the original parameter name, as `hint`. It is display
metadata only — never identity. Two terms differing only in hints are the same
term, and everything downstream must treat them that way.

## Free variables

An index that points past the outermost lambda is a free variable. Both
conversions accept an optional `freeNames` list to give those a name:
`freeNames[0]` is the free variable closest to the term, i.e. index (number of
enclosing binders) + 0.

```
toDeBruijn(λx. x y, freeNames = ['y'])   =  λ. 0 1
                                                  └─ 1 = one binder (λx) + position 0 in freeNames
```

A name bound by neither a lambda nor `freeNames` is an `unbound-variable` error;
an index past both is an `unbound-index` error. Conversions return these as
explicit results, never as exceptions.

## Named → de Bruijn (`toDeBruijn`)

The conversion walks the term carrying a context: the list of parameter names of
the lambdas currently in scope, innermost first. A variable's index is its
position in that list — and because lookup finds the _first_ occurrence,
shadowing resolves to the nearest binder with no special handling:

```
λx. λx. x   →   λ. λ. 0     (the inner x wins)
```

## De Bruijn → named (`toNamed`)

The reverse direction rebuilds names from hints, and this is where the one
genuinely subtle case lives. Hints are untrusted: nothing stops a term from
carrying the same hint on two nested binders while the inner body refers to the
**outer** one:

```
λ. λ. 1     with both hints 'x'
```

Naively reusing the hints prints λx. λx. x — which now means the _inner_ x. The
name has captured a variable that used to point elsewhere; the printed term is
simply a different term. So before reusing a hint, `toNamed` checks which outer
variables the body actually references. Only if the hint collides with one of
those names does it get freshened by appending a prime:

```
λ. λ. 1   →   λx. λx'. x      (renamed: body refers to the outer binder)
λ. λ. 0   →   λx. λx. x       (kept: plain shadowing, nothing captured)
```

Renaming only on real collisions keeps intentional shadowing readable while
never changing what a variable means.

## Beta reduction: shift and substitute

Contracting a redex `(λ. body) arg` means replacing every occurrence of the
bound variable in `body` with `arg` and removing the binder. With indices
instead of names, "the bound variable" is a number that changes meaning with
depth, so the machinery (`src/reduction/substitution.ts`) is two small functions
of index arithmetic.

**`shift(term, amount, cutoff)`** adds `amount` to every index that reaches
_outside_ the term — those pointing at binders past `cutoff` enclosing lambdas.
Indices below the cutoff are bound inside and stay put; the cutoff grows by one
each time the walk enters a lambda:

```
shift(λ. 0 1, 1)   =   λ. 0 2     (0 is bound by this λ; 1 reaches outside)
```

**`substitute(body, arg)`** walks `body` carrying `depth`, the number of lambdas
entered so far (so at the top, `depth` 0 is the variable the contracted binder
bound). At a variable with index k:

- `k === depth`: this is the bound variable. Replace it with `shift(arg, depth)`
  — the argument has moved under `depth` extra lambdas, so its free indices must
  grow by `depth` to keep pointing at the same binders.
- `k > depth`: the variable reaches past the contracted binder. That binder is
  gone, so the same target is now one step closer: `k - 1`.
- `k < depth`: bound inside `body` by a lambda that is still there. Unchanged.

Worked example — Church-boolean selection, `TRUE p q` with free `p`, `q`:

```
(λ. λ. 1) p q  →  (λ. p′) q  →  p         (p′ is p shifted under the λ)
```

Each arrow is one call to `substitute`; the second also decrements `q`'s
neighbors away. No renaming happens anywhere — that is the payoff of the
representation.

### Strategy, trace, budget

The engine (`src/reduction/`) separates three concerns:

- A **`Strategy`** only picks _where_ to reduce: `findRedex` returns a path of
  `'fn' | 'arg' | 'body'` edges, or null for "no redex". `normalOrder` picks the
  leftmost-outermost redex, which by the standardization theorem reaches the
  normal form whenever one exists — an outermost redex can discard a divergent
  argument it never evaluates.
- **`applyBetaAt(term, path)`** contracts the redex at a given path, rebuilding
  the spine immutably. It is also how a trace step is replayed, and later how a
  clicked redex in the diagram will be reduced.
- **`reduce(term, { maxSteps })`** loops `stepOnce` into a **trace**: an array
  of `{ before, redex, after }` steps plus an outcome. Some terms (`Ω`, `Y f`)
  have no normal form — Church–Rosser guarantees reduction can never reach a
  _wrong_ answer, but nothing guarantees it finishes — so the step budget is
  required and `'budget-exhausted'` is an ordinary outcome, distinct from
  `'normal-form'` and never an error.

## Round trips

`named → de Bruijn → named` is the identity whenever no freshening was needed.
When a binder was renamed, the new name sticks as the hint on the way back, so
the round trip holds **up to alpha-equivalence** — which, on the de Bruijn side,
is exact structural equality. That is the invariant the tests in
`src/syntax/__tests__/convert.test.ts` pin down with worked examples.
