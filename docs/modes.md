# Normal and compact modes — two transpilations, one program

## Problem

Church encodings make even small values geometrically large, and the widest
number representation pays the most: a signed integer is a pair of naturals, and
its operators carry pair-destructuring plumbing through every step. A trace
dominated by encoding machinery hides the computation the diagram exists to
show.

The first attempt at fixing this — one reduction with a "compact" presentation
layer of collapsed glyph boxes and aggregated steps on top — was rejected:
diagrams stopped being Tromp diagrams, and the compact view showed a computation
that never happened as drawn.

## Decision

One program, **two static transpilations**, each reduced for real:

- **Normal mode** — every number encodes in the _widest_ representation
  currently implemented (signed integers as pairs of naturals today; a wider
  tier would take over if one lands). The trace is the native computation,
  untouched.
- **Compact mode** — the transpiler's type-unification narrowing picks the
  narrowest sound encoding per value flow: bare Church naturals wherever nothing
  signed reaches them. Fewer steps, smaller diagrams, same results.

The principles, each load-bearing:

- **No runtime representation changes, ever.** Narrowing is decided at transpile
  time, per flow, by the same unification that dispatches operators
  (`resolveOperators(ir, { narrow })`). A dynamic demote/promote pass would
  inject non-β steps into the trace — either unexplainable mutations or hidden
  lies. Statically, every step of both traces is a real β-step of a real term.
- **Diagrams are always full Tromp diagrams.** No glyph boxes, no collapsed
  regions. Compactness comes from the encoding itself.
- **Each mode is internally honest.** Toggling switches between two different
  reductions; neither is an annotation of the other.

## The alignment

Toggling mid-scrub must land at the corresponding position, so the two traces
are related by a **monotone, anchor-based alignment**
(`alignTraces(wide, narrow)` in `packages/transpiler/src/alignment/`):

- Both transpilations share one IR, so control flow is identical: user-level
  β-steps (user lambdas, `IF` branches, loop plumbing) and top-level operator
  consumptions occur in the same order in both traces. These are the anchors,
  and they align exactly.
- Steps inside operator machinery aggregate into **blocks** that align interval
  ↔ interval; scrubbing inside a block maps proportionally
  (`correspondingStep`). Nested operator opens do not anchor — machinery may
  force nested operators a different number of times per width, so only opens
  outside any active region start a block. `(1 + 2) * 3` is one block in both
  traces.
- Region tracking rides on core's `forwardPaths` (term-path algebra across one
  β-step); no readbacks are needed to classify steps — a settled region is a
  normal form, and nothing fires strictly inside it again.
- **The fallback never throws.** If the event sequences ever mismatch, the
  remainder of both traces is covered by one proportional segment and the
  alignment reports `exact: false`. Budget truncation on one side is expected,
  not a mismatch: the tail aligns as a captioned block.

## Captions

The narrowing facts are static transpiler knowledge, attached per aligned block
and shown throughout it:

> 6 steps inside + — natural addition here; integer addition in normal mode (40
> steps) — settles to 3

The encoding words come from the operator seeds
(`packages/transpiler/src/seeds/`), which record each literal's and operator's
JS spelling, `PrimOp`, and per-mode width; the settled value is one structural
readback at the block's end, keyed by the seed's result kind (which also
resolves the `FALSE` ≡ `ZERO` ambiguity). Width-independent operators (boolean
logic and equality) caption without mode comparison; flows that are integer in
both modes (anything `-` or unary negation touches) say so.

## Budgets

Wide traces run several-fold longer, so the budgets differ: **100 000** steps in
normal mode, **10 000** in compact (`runSelectors.ts`). A mode hitting its
budget is a normal, explained outcome; when only the inactive mode exhausts, the
app says so in a badge rather than pretending the toggle is symmetric.

## Where things live

| Piece                                          | Package      | Why                                                          |
| ---------------------------------------------- | ------------ | ------------------------------------------------------------ |
| `forwardPaths` / `substitutionSites`           | `core`       | Generic trace infrastructure                                 |
| `narrow` option on `resolveOperators`          | `transpiler` | Narrowing is the width lattice's seeding, nothing downstream |
| Encoding seeds                                 | `transpiler` | Same pattern as provenance; knows JS spellings and widths    |
| `alignTraces` / `correspondingStep` / captions | `transpiler` | Needs the seeds; `transpiler → core` is an allowed edge      |
| Mode state, dual selectors, the toggle         | `app`        | Side effects and state stay in the app                       |

Dependency direction is unchanged: `app → {diagram, transpiler} → core`. The
`diagram` package is untouched by modes — it renders whatever term it is given,
and nothing else.
