# transpiler — source language → lambda term

Translates real source code into a `core` term. JavaScript first; the
architecture should not assume JavaScript is the only input.

## Scope

Read @../../docs/scope.md before adding support for any construct. Tiers are
enforced, not aspirational. If asked for something above the current tier, name
the tier it belongs to rather than implementing it.

## Structure

Keep three stages strictly separate:

1. **Parse** — source → AST. Use an existing parser for JavaScript (Acorn or the
   TypeScript compiler API); do not hand-roll a JS parser.
2. **Desugar** — AST → a tiny intermediate language of just variables,
   abstraction, application, and literals. Every construct's simplification is
   one rule here.
3. **Encode** — intermediate language → `core` term, applying the Church/Scott
   encodings recorded in `docs/scope.md`.

Most bugs are desugaring bugs. Keeping stage 2 free of both JavaScript syntax
and lambda encoding is what makes them findable, and what makes a second source
language cheap to add later.

## Traceability

Every emitted subterm carries provenance back to its source range. This is not
optional: the app highlights the source line corresponding to the redex being
reduced, and that link is a headline feature. Provenance must survive desugaring
and encoding.

## Honesty about limits

Unsupported constructs produce a clear, specific diagnostic naming the construct
and its tier. Never emit a term that silently approximates different semantics —
a wrong animation teaches something false, which is worse than a refusal.

## Testing

Each supported construct gets a fixture: source in, expected term out, expected
final normal form. Assert on the transpiled term structure, not only on the
reduction result — two different encodings can share a normal form while
producing completely different diagrams.
