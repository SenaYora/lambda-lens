import { shift } from '../../reduction';
import { App, Lam, type Term, Var } from '../../term';
import { FALSE, TRUE } from './booleans';

/**
 * PAIR = λa b s. s a b — stores a and b by waiting for a selector s.
 * PAIR x y reduces to λs. s x y: a value that hands its two components to
 * whatever boolean it is given. The selector must be the LAST parameter,
 * after the data — it is supplied later, by FIRST/SECOND.
 */
export const PAIR = Lam('a', 'b', 's', App(Var(0), Var(2), Var(1)));

/** FIRST = λp. p TRUE — asks the pair to select its first component. */
export const FIRST = Lam('p', App(Var(0), TRUE));

/** SECOND = λp. p FALSE — asks the pair to select its second component. */
export const SECOND = Lam('p', App(Var(0), FALSE));

/**
 * PAIR_SHUFFLE = λp. p (λa b. PAIR b a) — swaps the components. Rather
 * than extracting twice with FIRST and SECOND (which copies p and pays
 * each selection separately), the pair is applied to a two-parameter
 * continuation that receives both components at once and rebuilds them
 * swapped. This is the whole integer NEGATE once (a, b) encodes a − b.
 */
export const PAIR_SHUFFLE = Lam(
  'p',
  App(Var(0), Lam('a', 'b', App(PAIR, Var(0), Var(1)))),
);

/**
 * Builds the pair VALUE λs. s a b directly, skipping the two beta steps
 * PAIR a b would spend. The components move under the selector binder, so
 * their free indices shift up by one.
 */
export function fromPair(first: Term, second: Term): Term {
  return Lam('s', App(Var(0), shift(first, 1), shift(second, 1)));
}

/** True iff the term references the binder `target` steps above it. */
function mentionsIndex(term: Term, target: number): boolean {
  switch (term.kind) {
    case 'var':
      return term.index === target;
    case 'lam':
      return mentionsIndex(term.body, target + 1);
    case 'app':
      return mentionsIndex(term.fn, target) || mentionsIndex(term.arg, target);
  }
}

/**
 * Display-time narrowing: recognize an already-reduced term as a pair
 * value λs. s a b, or null. Purely structural — it never reduces.
 *
 * The components come back as Terms, not values: nested narrowing (an
 * integer is a pair of naturals) composes recognizers at the display
 * layer. A component that mentions the selector s is rejected — it could
 * not be moved out from under the binder.
 */
export function readPair(
  term: Term,
): { readonly first: Term; readonly second: Term } | null {
  if (term.kind !== 'lam') return null;
  const body = term.body;
  if (body.kind !== 'app' || body.fn.kind !== 'app') return null;
  const selector = body.fn.fn;
  if (selector.kind !== 'var' || selector.index !== 0) return null;
  const first = body.fn.arg;
  const second = body.arg;
  if (mentionsIndex(first, 0) || mentionsIndex(second, 0)) return null;
  // Safe to shift back down: neither component references the selector.
  return { first: shift(first, -1), second: shift(second, -1) };
}
