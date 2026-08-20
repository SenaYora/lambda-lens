import { App, Lam, type Term, Var } from '../../../term';
import { Y } from '../../combinators';
import { AND, FALSE, IF, NOT, TRUE } from '../booleans';
import { FIRST, PAIR, SECOND } from '../pairs';

/** Builds the Church numeral for n: λf. λx. f (f … (f x)) — n applications of f. */
export function fromNatural(n: number): Term {
  if (!Number.isInteger(n) || n < 0) {
    // Church numerals encode naturals only; anything else is a caller bug.
    throw new Error(`fromNatural(${n}): expected a non-negative integer`);
  }
  let body: Term = Var(0);
  for (let i = 0; i < n; i++) body = App(Var(1), body);
  return Lam('f', Lam('x', body));
}

export const ZERO = fromNatural(0);
export const ONE = fromNatural(1);
export const TWO = fromNatural(2);
export const THREE = fromNatural(3);
export const FOUR = fromNatural(4);
export const FIVE = fromNatural(5);
export const SIX = fromNatural(6);
export const SEVEN = fromNatural(7);
export const EIGHT = fromNatural(8);
export const NINE = fromNatural(9);

/**
 * IS_ZERO = λn. n (λ_. FALSE) TRUE — run the numeral: start from TRUE, and
 * any application of the step function flips to FALSE. Only ZERO applies
 * it zero times and keeps the TRUE.
 */
export const IS_ZERO = Lam('n', App(Var(0), Lam('_', FALSE), TRUE));

/** SUCCESSOR = λn f x. f (n f x) — applies f once more than n does. */
export const SUCCESSOR: Term = Lam(
  'n',
  'f',
  'x',
  App(Var(1), App(Var(2), Var(1), Var(0))),
);

/** ADD = λm n f x. m f (n f x) — applies f n times, then m more times. */
export const ADD = Lam(
  'm',
  'n',
  'f',
  'x',
  App(Var(3), Var(1), App(Var(2), Var(1), Var(0))),
);

/**
 * MULTIPLY = λm n f. m (n f) — one step of the product is an n-loop of f,
 * run m times: function composition doing arithmetic.
 */
export const MULTIPLY: Term = Lam(
  'm',
  'n',
  'f',
  App(Var(2), App(Var(1), Var(0))),
);

/**
 * EXPONENT = λm n. n m — m^n is n-fold self-composition of "multiply by
 * m", which is exactly what running the numeral n on m computes.
 */
export const EXPONENT: Term = Lam('m', 'n', App(Var(0), Var(1)));

/**
 * PREDECESSOR = λn. FIRST (n step (PAIR ZERO ZERO)) with
 * step = λp. PAIR (SECOND p) (SUCCESSOR (SECOND p)).
 * A numeral cannot be peeled from the outside, so run it as a loop that
 * rebuilds the count while remembering the previous value: the pair walks
 * (0,0) → (0,1) → (1,2) → … → (n−1, n), then FIRST reads n−1.
 * Truncated at the bottom: PREDECESSOR ZERO is ZERO.
 */
export const PREDECESSOR: Term = Lam(
  'n',
  App(
    FIRST,
    App(
      Var(0),
      Lam(
        'p',
        App(PAIR, App(SECOND, Var(0)), App(SUCCESSOR, App(SECOND, Var(0)))),
      ),
      App(PAIR, ZERO, ZERO),
    ),
  ),
);

/**
 * SUBTRACT = λm n. n PREDECESSOR m — take the predecessor of m, n times.
 * This is monus, not integer subtraction: it saturates at ZERO, so
 * SUBTRACT TWO THREE is ZERO. Real negatives live in the integer encoding.
 */
export const SUBTRACT: Term = Lam('m', 'n', App(Var(0), PREDECESSOR, Var(1)));

/** LESSER_OR_EQUAL = λm n. IS_ZERO (SUBTRACT m n) — m ≤ n iff m − n bottoms out at ZERO. */
export const LESSER_OR_EQUAL: Term = Lam(
  'm',
  'n',
  App(IS_ZERO, App(SUBTRACT, Var(1), Var(0))),
);

/** EQUALS = λm n. AND (m ≤ n) (n ≤ m). */
export const EQUALS: Term = Lam(
  'm',
  'n',
  App(
    AND,
    App(LESSER_OR_EQUAL, Var(1), Var(0)),
    App(LESSER_OR_EQUAL, Var(0), Var(1)),
  ),
);

/** GREATER_OR_EQUAL = λm n. LESSER_OR_EQUAL n m — same check, arguments swapped. */
export const GREATER_OR_EQUAL: Term = Lam(
  'm',
  'n',
  App(LESSER_OR_EQUAL, Var(0), Var(1)),
);

/** LESSER = λm n. NOT (LESSER_OR_EQUAL n m) — strictly less is "not ≥". */
export const LESSER: Term = Lam(
  'm',
  'n',
  App(NOT, App(LESSER_OR_EQUAL, Var(0), Var(1))),
);

/** GREATER = λm n. NOT (LESSER_OR_EQUAL m n) — strictly greater is "not ≤". */
export const GREATER: Term = Lam(
  'm',
  'n',
  App(NOT, App(LESSER_OR_EQUAL, Var(1), Var(0))),
);

/** NOT_EQUALS = λm n. NOT (EQUALS m n). */
export const NOT_EQUALS: Term = Lam(
  'm',
  'n',
  App(NOT, App(EQUALS, Var(1), Var(0))),
);

/**
 * DIVIDE = Y (λself m n. IF (m < n) ZERO (SUCCESSOR (self (m − n) n))) —
 * DIVIDE m ZERO recurses forever and the caller's step budget runs out:
 * divergence is the calculus's honest answer to division by zero.
 */
export const DIVIDE: Term = App(
  Y,
  Lam(
    'self',
    'm',
    'n',
    App(
      IF,
      App(LESSER, Var(1), Var(0)),
      ZERO,
      App(SUCCESSOR, App(Var(2), App(SUBTRACT, Var(1), Var(0)), Var(0))),
    ),
  ),
);

/**
 * MODULO = Y (λself m n. IF (m < n) m (self (m − n) n)) —
 * Diverges on a ZERO divisor for the same reason.
 */
export const MODULO: Term = App(
  Y,
  Lam(
    'self',
    'm',
    'n',
    App(
      IF,
      App(LESSER, Var(1), Var(0)),
      Var(1),
      App(Var(2), App(SUBTRACT, Var(1), Var(0)), Var(0)),
    ),
  ),
);

/**
 * Display-time narrowing: recognize an already-reduced term as a Church
 * numeral, or null. Purely structural — peel the λf. λx. f (f … x) spine
 * and count the applications of f. It never reduces: narrowing happens
 * only when showing a result.
 *
 * FALSE and ZERO are the same term, so readNatural(FALSE) is 0 — see the
 * matching note on readBoolean.
 */
export function readNatural(term: Term): number | null {
  if (term.kind !== 'lam' || term.body.kind !== 'lam') return null;
  let body = term.body.body;
  let count = 0;
  while (body.kind === 'app') {
    // Each spine node must apply f (index 1 under the two binders).
    if (body.fn.kind !== 'var' || body.fn.index !== 1) return null;
    body = body.arg;
    count++;
  }
  // The spine must bottom out at x (index 0).
  return body.kind === 'var' && body.index === 0 ? count : null;
}
