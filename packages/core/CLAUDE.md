# core — terms, parsing, reduction

The engine. Pure TypeScript, zero dependencies, no DOM, no React, no rendering
concerns. Everything downstream is built on the types defined here, so changes
to the term representation are breaking changes — flag them as such.

## Term representation

Use **de Bruijn indices** internally. Names are kept only as display metadata,
never as identity. This removes alpha-conversion and capture-avoidance from the
hot path, and it maps directly onto Tromp diagrams, where a variable is a line
to its binder rather than a name.

Keep a separate named surface syntax for parsing and printing. Convert at the
boundary, both directions, and test the round trip. The representation and both
conversions are documented in `docs/de-bruijn.md` at the repo root.

## Reduction

- **Normal order (leftmost-outermost) first.** It reaches a normal form whenever
  one exists, which matters when the point is showing the computation finish.
- Design the reducer behind a strategy interface from day one so call-by-value
  and call-by-need can be added without rewriting callers. Do not implement them
  yet — ship one correct strategy first.
- Reduction produces a **trace**, not just a result: an ordered sequence of
  steps, each carrying the term before, the redex position, and the term after.
  The animation is a consumer of this trace. A reducer that only returns the
  final term is not useful here.
- Every step must be individually replayable and reversible. No hidden state
  between steps.
- Divergence is normal and expected. Every entry point takes a step budget and
  reports "budget exhausted" as a distinct outcome from "normal form reached" —
  never as an error and never as an infinite loop.

## Testing

Each reduction rule gets a worked example with the expected trace, not just the
expected output. Include the classics as regression tests: `Ω` diverges, `Y`
unfolds, Church arithmetic identities hold.
