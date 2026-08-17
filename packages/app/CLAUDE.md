# app — React application

The only package allowed to have side effects, state, and DOM concerns. It
composes `core`, `diagram`, and `transpiler`; it must not reimplement any of
their logic. If a computation feels like it belongs in a component, it probably
belongs in a package instead.

## Core interaction

The primary surface: source or lambda term on one side, diagram on the other,
transport controls between them.

- Step forward, step back, play, pause, scrub to an arbitrary step.
- Reduction is driven by the trace from `core` — the app never mutates terms
  itself.
- Because the trace is precomputed and reversible, scrubbing backward is a
  lookup, not a re-derivation. Do not rebuild state by replaying from step zero.
- While a step is highlighted, highlight the corresponding source range using
  the transpiler's provenance data.

## State

Keep the reduction trace immutable in state. The current step is an index into
it. Resist storing derived data — layouts are cheap to recompute and expensive
to keep in sync.

## Performance

Long traces are expected. Render only the current step's layout, and interpolate
to the neighboring one during animation. Don't precompute every layout up front.

Divergent terms hit the step budget rather than hanging. Surface "budget
exhausted" as a normal, explained outcome in the UI — non-termination is a real
and interesting property of a term, not a failure state.

## Accessibility and theming

Colors come from CSS variables defined once, with light and dark values. The
diagram is the content, so it needs a text alternative: expose the current term
in readable notation alongside the visual.
