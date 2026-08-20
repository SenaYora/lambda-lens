import { shift } from '../../reduction';
import { App, Lam, type Term, Var } from '../../term';
import { OMEGA } from '../combinators';
import { FALSE, TRUE } from './booleans';
import { SUCCESSOR, ZERO } from './numbers/naturals';
import { FIRST, PAIR, SECOND } from './pairs';

/**
 * NIL = λc n. n — the empty list ignores the cons step and returns the
 * base value. Same term as FALSE and ZERO — see the note on readBoolean.
 */
export const NIL: Term = Lam('c', 'n', Var(0));

/**
 * CONS = λh t c n. c h (t c n) — prepends h by applying the step to h and
 * the folded tail. A Church list IS its own right fold: [a, b] is
 * λc n. c a (c b n), a Church numeral whose applications carry payloads.
 */
export const CONS: Term = Lam(
  'h',
  't',
  'c',
  'n',
  App(Var(1), Var(3), App(Var(2), Var(1), Var(0))),
);

/**
 * IS_EMPTY = λl. l (λ_ _. FALSE) TRUE — run the fold: start from TRUE, and
 * any cons step flips to FALSE. Only NIL folds zero times and keeps the
 * TRUE. Mirrors IS_ZERO.
 */
export const IS_EMPTY: Term = Lam('l', App(Var(0), Lam('_', '_', FALSE), TRUE));

/**
 * HEAD = λl. l TRUE Ω — as a step function, TRUE keeps the head and
 * discards the folded tail, so the first cell wins. On NIL the fold
 * returns the base value Ω and the reduction diverges: an empty list has
 * no head, and divergence is the calculus's honest "no answer" (as with
 * DIVIDE by zero). On a non-empty list, normal order discards the Ω
 * without ever reducing it.
 */
export const HEAD: Term = Lam('l', App(Var(0), TRUE, OMEGA));

/**
 * TAIL = λl. FIRST (l step (PAIR NIL NIL)) with
 * step = λh p. PAIR (SECOND p) (CONS h (SECOND p)).
 * A fold cannot stop after one cell, so rebuild the list while remembering
 * the previous rebuild — PREDECESSOR's pair-trick with payload: the fold
 * walks (NIL, NIL) → (NIL, [c]) → ([c], [b,c]) → ([b,c], [a,b,c]), then
 * FIRST reads the rebuild that is missing the head. Truncated at the
 * bottom: TAIL NIL is NIL, as PREDECESSOR ZERO is ZERO.
 */
export const TAIL: Term = Lam(
  'l',
  App(
    FIRST,
    App(
      Var(0),
      Lam(
        'h',
        'p',
        App(PAIR, App(SECOND, Var(0)), App(CONS, Var(1), App(SECOND, Var(0)))),
      ),
      App(PAIR, NIL, NIL),
    ),
  ),
);

/** LENGTH = λl. l (λ_ acc. SUCCESSOR acc) ZERO — count the cells, ignoring their contents. */
export const LENGTH: Term = Lam(
  'l',
  App(Var(0), Lam('_', 'acc', App(SUCCESSOR, Var(0))), ZERO),
);

/**
 * APPEND = λl m c n. l c (m c n) — fold l, but bottom out in the fold of m
 * instead of the base value. The body is exactly ADD's: concatenation is
 * addition whose applications carry payloads.
 */
export const APPEND: Term = Lam(
  'l',
  'm',
  'c',
  'n',
  App(Var(3), Var(1), App(Var(2), Var(1), Var(0))),
);

/**
 * MAP = λf l c n. l (λh acc. c (f h) acc) n — refold, transforming each
 * head on the way through. No Y combinator: the list runs its own loop.
 */
export const MAP: Term = Lam(
  'f',
  'l',
  'c',
  'n',
  App(
    Var(2),
    Lam('h', 'acc', App(Var(3), App(Var(5), Var(1)), Var(0))),
    Var(0),
  ),
);

/**
 * FILTER = λp l c n. l (λh acc. p h (c h acc) acc) n — the boolean p h
 * itself selects between keeping the cell and skipping to the folded rest,
 * the way IF would.
 */
export const FILTER: Term = Lam(
  'p',
  'l',
  'c',
  'n',
  App(
    Var(2),
    Lam('h', 'acc', App(Var(5), Var(1), App(Var(3), Var(1), Var(0)), Var(0))),
    Var(0),
  ),
);

/**
 * FOLD = λf init l. l f init — the right fold is the list applied to the
 * step and base directly; FOLD only names the operation.
 */
export const FOLD: Term = Lam('f', 'init', 'l', App(Var(0), Var(2), Var(1)));

/**
 * Builds the list VALUE λc n. c a₀ (c a₁ … n) directly, skipping the steps
 * a CONS chain would spend. The elements move under the two binders, so
 * their free indices shift up by two.
 */
export function fromArray(items: readonly Term[]): Term {
  const spine = items.reduceRight<Term>(
    (rest, item) => App(Var(1), shift(item, 2), rest),
    Var(0),
  );
  return Lam('c', Lam('n', spine));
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
 * Display-time narrowing: recognize an already-reduced term as a list
 * value λc n. c a₀ (c a₁ … n), or null. Purely structural — it never
 * reduces.
 *
 * Elements come back as Terms, not values — nested narrowing (a list of
 * numerals) composes recognizers at the display layer. An element that
 * mentions c or n is rejected — it could not be moved out from under the
 * binders.
 *
 * NIL, FALSE and ZERO are the same term, so readList(ZERO) is [] — see
 * the matching note on readBoolean.
 */
export function readList(term: Term): readonly Term[] | null {
  if (term.kind !== 'lam' || term.body.kind !== 'lam') return null;
  const items: Term[] = [];
  let spine = term.body.body;
  while (spine.kind === 'app') {
    if (spine.fn.kind !== 'app') return null;
    const step = spine.fn.fn;
    if (step.kind !== 'var' || step.index !== 1) return null;
    const item = spine.fn.arg;
    if (mentionsIndex(item, 0) || mentionsIndex(item, 1)) return null;
    // Safe to shift back down: the element references neither binder.
    items.push(shift(item, -2));
    spine = spine.arg;
  }
  return spine.kind === 'var' && spine.index === 0 ? items : null;
}
