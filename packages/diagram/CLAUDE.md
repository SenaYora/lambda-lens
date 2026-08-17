# diagram — Tromp diagram layout and rendering

Turns a `core` term into geometry, and geometry into SVG. Knows nothing about
JavaScript, the transpiler, or React state.

## The notation

A Tromp diagram draws binding structure directly:

- Each **abstraction** (`λ`) is a horizontal line.
- Each **variable occurrence** is a vertical line dropping from the horizontal
  line of the lambda that binds it. Depth of the binder is read off
  geometrically — this is why the core uses de Bruijn indices.
- An **application** joins the two subterms with a horizontal link at the
  bottom, connecting the leftmost vertical line of each.

Pick one style (Tromp documents a standard and an alternative variant), state
the choice here, and stay consistent. Mixing variants makes diagrams unreadable.

## Layout

Layout is a **pure function**: term in, positioned primitives out. No SVG
strings, no DOM, no side effects in the layout pass. Rendering is a separate,
thin step over that output. This split is what makes the layout testable and the
animation possible.

Give every primitive a **stable identity derived from its position in the
term**, not from array order. Animation is a diff between two layouts; without
stable IDs a beta-reduction looks like everything vanishing and everything else
appearing, instead of one redex collapsing.

## Animation

The animation consumes a reduction trace from `core`. For each step, render the
before-layout and after-layout and interpolate between them. The redex being
contracted must be visually distinguishable before it contracts — the whole
point is seeing _which_ part is about to move.

Design for terms that are large and deep. Long-term concerns: viewport panning,
zoom, and collapsing subterms. Don't build these yet, but don't hardcode
assumptions that a diagram fits on screen.

## Constraints

- SVG only, never Canvas — nodes must stay inspectable, hoverable, and
  animatable.
- Deterministic output: the same term always yields the same layout, so diagrams
  can be snapshot-tested.
- Theme-aware colors via CSS variables. Never hardcode a hex value in layout
  code.
