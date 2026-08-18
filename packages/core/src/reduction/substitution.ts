import type { Term } from '../term';
import { App, Lam, Var } from '../term';

// The index arithmetic behind beta reduction (TAPL-style shift/substitute,
// with the binder-removal decrement fused into substitute). Worked examples
// in docs/de-bruijn.md.

/** Add `amount` to every index that reaches outside the term (past `cutoff` enclosing binders). */
export function shift(term: Term, amount: number, cutoff = 0): Term {
  switch (term.kind) {
    case 'var':
      // Below the cutoff the index is bound inside the shifted region and
      // must not move.
      return term.index < cutoff ? term : Var(term.index + amount);
    case 'lam':
      return Lam(term.hint, shift(term.body, amount, cutoff + 1));
    case 'app':
      return App(
        shift(term.fn, amount, cutoff),
        shift(term.arg, amount, cutoff),
      );
  }
}

/** The beta contraction body: `(λ. body) arg` → `substitute(body, arg)`. */
export function substitute(body: Term, arg: Term): Term {
  function go(t: Term, depth: number): Term {
    switch (t.kind) {
      case 'var':
        // index === depth is the variable the contracted binder bound:
        // replace it with arg, shifted past the `depth` binders it moved
        // under. Indices past the binder lose one step of distance because
        // the binder is gone; indices below it are untouched.
        if (t.index === depth) return shift(arg, depth);
        return t.index > depth ? Var(t.index - 1) : t;
      case 'lam':
        return Lam(t.hint, go(t.body, depth + 1));
      case 'app':
        return App(go(t.fn, depth), go(t.arg, depth));
    }
  }
  return go(body, 0);
}
