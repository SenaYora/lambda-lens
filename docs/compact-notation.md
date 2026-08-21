# Compact notation — the notation trace

_Decided and implemented 2026-08-21. The UI toggle lives in the app's
`DisplayControls`, defaulting to on. The "as built" notes below record where the
implementation refined the original design._

## Problem

Church encodings make even small values geometrically large: `100` is a 100-deep
application spine, `+` is a fixed but non-trivial diagram. A trace dominated by
encoding plumbing hides the structure of the computation the diagram exists to
show.

Per-step structural recognition (collapse any subterm that reads back as a
numeral) is not enough:

- The moment `ADD 2 3` starts reducing, the intermediate terms are not numerals,
  so the region would expand mid-computation and become anonymous.
- Under normal order the result often **never materializes** as a standalone
  numeral. In `(1 + 2) * 3`, `MULTIPLY` contracts first and `ADD 1 2` is applied
  directly to the multiplier's argument — no subterm ever equals `3`.

## Decision

The app drives playback from one of **two traces over one reduction**:

1. The **full trace** — `core`'s `ReductionTrace`, every β-step, unchanged.
2. The **notation trace** — a derived view in which recognized values and
   operators render as compact labeled glyphs, computation inside a glyph region
   is aggregated, and every change of representation is an explicit, captioned
   step ("integer 1 opens as the pair ⟨1, 0⟩ encoding 1 − 0").

The principles, each load-bearing:

- **One source of truth.** The reducer runs once. The notation trace is compiled
  from the full trace and can never disagree with it — a drifted "simplified"
  animation would teach something false.
- **Glyphs are annotations, not terms.** A notation step references the _real_
  term from the full trace plus a side table `path → glyph` marking collapsed
  regions. There is no second term representation to keep in sync; layout simply
  stops recursing where the table says so and emits a glyph primitive. Node
  identities stay term paths, so the existing layout-matching machinery keeps
  working.
- **Explicit step kinds.** A notation step is one of:
  - `beta` — one or more consecutive full-trace steps. Consecutive β-steps whose
    redex lies inside a glyph region are aggregated into a single animated
    transition (`[+] [2] [3] → [5]`, "12 steps inside +").
  - `reveal` — zero full-trace steps; a glyph peels one representation level
    because the computation is about to consume its structure.
  - `collapse` — zero full-trace steps; a tracked region reads back as a value
    again and folds into a glyph, with a caption ("+ settles to 3").
  - A fourth kind, `relabel` (same geometry, new meaning), was planned but
    turned out to have no occurrence in practice: meaning changes always
    coincide with an aggregated `beta` or a `collapse`, whose captions carry the
    information. It can be added if a case appears.
- **The alignment map is data.** Every notation step carries the range of
  full-trace indices it covers (empty for representation steps). Switching
  traces mid-scrub, and source highlighting via provenance, both go through this
  map.
- **A representation ladder, peeled lazily.** An integer glyph `1` reveals to a
  pair `⟨1, 0⟩` of natural glyphs, which reveal to Church structure only if the
  computation digs that deep. The diagram is always exactly as raw as the
  reduction requires.
- **Representation steps look different.** Reveal/collapse/relabel animate as a
  morph (crossfade), never as a redex contraction, and show their caption —
  users must not count representation changes as computation.

### Honesty limits

- Aggregation never skips a β-step whose redex lies **outside** operator
  machinery; the full trace remains one toggle away, and toggling at an
  aggregated frame lands on the exact full-trace step it covers.
- When an outer redex genuinely consumes a region's structure (substitutes into
  it, applies it), the region's identity is gone — a `reveal` fires and the raw
  structure is shown. Expansion at that moment is honest; keeping the box would
  be a lie.
- Recognition is seeded statically (see below), then tracked through the trace.
  A hand-written term that happens to be alpha-equivalent to `ADD` still
  collapses only if recognized at step 0 or read back later — glyphs claim
  nothing they cannot prove.

## Mechanics

**Seeds (transpiler).** `encode` already records a `pathKey → SourceSpan` side
table (provenance) per emitted IR node. It grows a sibling list of **notation
seeds** — `{ path, glyph: { kind, label }, result? }` — for every literal and
operator constant it emits. Labels are the JavaScript spellings the user wrote
(`+`, `<=`, `!==`); an operator's `result` kind (integer or boolean, decided by
the same dispatch that picked its term) tells the builder which readback ends
its computation. Natural glyphs are never seeded — they are born when an integer
opens as its pair of naturals.

**Origin tracking (core).** To know that the blob mid-computation is still "the
`+`", glyph regions are traced across steps at the term-path level: given a
step's redex path, every path in the after-term maps to the before-term path it
descends from — the same arithmetic `diagram`'s `matchLayouts` performs on
layout ids, one level lower. Readbacks (`readNatural`, the integer/pair/ boolean
readers) decide when a tracked region has settled back into a value.

**Builder (transpiler, as built).** `buildNotationTrace(trace, seeds)` walks the
full trace once, maintaining three marker sets whose paths it maps across every
step with core's `forwardPaths`:

- **Value glyphs** — intact encoded values and unconsumed operator constants.
  Closed terms survive substitution verbatim, so a glyph rides along (and
  duplicates, and vanishes with an erased argument) purely by path mapping.
- **Regions** — operator machinery. When a redex applies an operator glyph, the
  glyph becomes a region rooted at the contractum; every step whose redex falls
  inside a region aggregates into the current `beta` run, captioned by the
  outermost region ("34 steps inside +"). A region whose head reduces to a
  lambda and gets applied is _rebased_ onto the new contractum — it is still the
  same computation consuming its next operand — unless the application happens
  inside another region, in which case that machinery is consuming its result
  and the region dissolves into it.
- **Islands** — operand copies inside machinery, created at the substitution
  sites when a non-glyph operand enters a region. Steps inside an island stay
  visible, so lazily-evaluated user code (a function call passed to `+`, the
  branches a comparison selects between) never disappears into an aggregate.
  When a region and an island land on the same path, pre-step containment
  decides the hand-over: machinery that grew up onto its operand slot claims it
  (the operand was plumbing after all); machinery that reduced _to_ an island
  has delivered its result (a selected branch) and is spent.

`reveal` frames fire when a redex consumes a **value** glyph outside any region:
an integer opens as its pair of naturals (which become glyphs of their own — the
ladder), a boolean names the branch it selects. Inside a region the same
transformations happen silently as part of the aggregate. After every
non-aggregated step and at every run boundary the builder tries readbacks at
region, island and root paths; a hit emits a `collapse` frame. An operator's
expected result kind (from the seed) picks the readback, resolving the `FALSE` ≡
`ZERO` ambiguity.

Output: `NotationTrace` — frames of
`{ termIndex, glyphs, enter: { kind, from, to, caption } }`, each referencing a
term of the full trace by index.

**Rendering (diagram).** `layoutTerm` accepts the glyph table, stops recursion
at glyph paths and emits a `glyph` primitive (compact labeled box with a root
line so application bars still attach). `matchLayouts` is untouched — the app
renders frames statically today; interpolation, and mapping interior ids onto
enclosing glyphs, land together with step animation.

## Where things live

| Piece                                  | Package      | Why                                                                    |
| -------------------------------------- | ------------ | ---------------------------------------------------------------------- |
| Term-path origin tracking, readbacks   | `core`       | Generic trace infrastructure; readbacks already live here              |
| `NotationTrace` / glyph table types    | `core`       | Shared by transpiler (producer) and diagram (consumer); no cross-edge  |
| Notation seeds from encode + types     | `transpiler` | Same pattern as provenance; only unification knows natural vs. integer |
| `buildNotationTrace`                   | `transpiler` | Needs the seeds; `transpiler → core` is an allowed edge                |
| `glyph` layout primitive and rendering | `diagram`    | Pure geometry; input types come from `core`                            |
| Trace selection, captions, the toggle  | `app`        | Side effects and state stay in the app                                 |

Dependency direction is unchanged: `app → {diagram, transpiler} → core`.

## Implementation (as built, 2026-08-21)

1. **core** — `reduction/origin.ts`: `substitutionSites` and `forwardPaths` map
   term paths across one β-step (duplication, erasure, the dissolved binder).
   `notation/notation.ts`: `Glyph`, `GlyphTable`, `NotationFrame`,
   `NotationTrace`, `glyphPath` (keys match diagram node ids).
2. **transpiler** — `notation/seeds.ts`: `encode` records a seed per `int`,
   `bool` and `prim` IR node, with the operator's JS spelling as label and its
   result kind. `notation/build.ts`: the builder described above.
3. **diagram** — `GlyphBox` primitive; `layoutTerm(term, glyphs?)` stops at
   glyph paths; `renderSvg` draws box + label + root line, themed via
   `--tromp-glyph`, `--tromp-glyph-fill`, `--tromp-glyph-label`.
4. **app** — `state/notation/` slice (cross-feature: run selectors read it) +
   `compactNotationToggled` thunk remapping the playback position through the
   alignment map; `selectNotationTrace` / `selectCurrentFrame` /
   `selectCurrentGlyphs` / `selectCurrentCaption`; the current caption renders
   as a badge over the diagram.

Worked examples covered by tests: a literal program is one glyph and zero steps;
`1 + 2` is one aggregated run collapsing to `[3]`; `(1 + 2) * 3` aggregates
entirely under `*` (the inner sum reveals and dissolves inside the aggregate —
the value `3` never exists under normal order); `add(2, 3)` keeps its two user
β-steps visible; `1 / 0` is one budget-exhausted run that never collapses; a
`while` loop shows its structural steps with one aggregated condition run per
iteration.

## Deferred

- **Step animation.** Frames render statically today. When interpolation lands,
  representation steps must morph (crossfade) while `beta` steps contract, and
  `matchLayouts` needs the fallback mapping interior ids onto the enclosing
  glyph.
- **Aggregation cap.** A whole glyph-internal run folds into one frame, even
  division's `Y` unfolding (hundreds of steps). Honest and compact; revisit if a
  progress signal inside long runs turns out to matter.
- **Toggle persistence** (localStorage) — cosmetic.
- **`relabel` frames** — see the step-kinds note above.
