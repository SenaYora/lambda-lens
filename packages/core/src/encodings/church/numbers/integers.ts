import { App, Lam, type Term, Var } from '../../../term';
import { IF, NOT, XOR } from '../booleans';
import { fromPair, PAIR, PAIR_SHUFFLE, readPair } from '../pairs';
import * as NATURAL from './naturals';
import { fromNatural } from './naturals';

// An integer is a pair of naturals (a, b) encoding a − b: the difference
// representation. Operators destructure their input by applying the pair
// to a two-parameter continuation — p (λa b. …) hands over both
// components at once, where FIRST p and SECOND p would copy p and pay
// each selection separately.

export function fromInteger(n: number): Term {
  if (!Number.isInteger(n)) {
    throw new Error(`fromInteger(${n}): expected an integer`);
  }

  if (n < 0) return fromPair(NATURAL.ZERO, fromNatural(Math.abs(n)));
  return fromPair(fromNatural(Math.abs(n)), NATURAL.ZERO);
}

/**
 * NORMALIZE = λp. p (λa b. IF (a ≤ b) (PAIR 0 (b − a)) (PAIR (a − b) 0)) —
 * collapses a pair to its canonical spelling. Never required for
 * correctness (every operator accepts non-canonical pairs); it only keeps
 * the components from growing.
 */
export const NORMALIZE = Lam(
  'p',
  App(
    Var(0),
    Lam(
      'a',
      'b',
      App(
        IF,
        App(NATURAL.LESSER_OR_EQUAL, Var(1), Var(0)),
        App(PAIR, NATURAL.ZERO, App(NATURAL.SUBTRACT, Var(0), Var(1))),
        App(PAIR, App(NATURAL.SUBTRACT, Var(1), Var(0)), NATURAL.ZERO),
      ),
    ),
  ),
);

/** Negating a − b is swapping the components: NEGATE IS PAIR_SHUFFLE. */
export const NEGATE: Term = PAIR_SHUFFLE;

/** IS_ZERO = λp. p EQUALS — zero iff a = b. */
export const IS_ZERO = Lam('p', App(Var(0), NATURAL.EQUALS));

/** IS_NEGATIVE = λp. p LESSER — strictly negative iff a < b. */
export const IS_NEGATIVE = Lam('p', App(Var(0), NATURAL.LESSER));

/** IS_POSITIVE = λp. p GREATER — strictly positive iff a > b. */
export const IS_POSITIVE = Lam('p', App(Var(0), NATURAL.GREATER));

/** ADD = λp q. p (λa b. q (λc d. PAIR (a + c) (b + d))) — componentwise. */
export const ADD = Lam(
  'p',
  'q',
  App(
    Var(1),
    Lam(
      'a',
      'b',
      App(
        Var(2),
        Lam(
          'c',
          'd',
          App(
            PAIR,
            App(NATURAL.ADD, Var(3), Var(1)),
            App(NATURAL.ADD, Var(2), Var(0)),
          ),
        ),
      ),
    ),
  ),
);

/** SUBTRACT = λp q. ADD p (NEGATE q) — real subtraction, not monus. */
export const SUBTRACT = Lam('p', 'q', App(ADD, Var(1), App(NEGATE, Var(0))));

/** SUCCESSOR = λp. ADD p 1. */
export const SUCCESSOR = Lam('p', App(ADD, Var(0), fromInteger(1)));

/**
 * PREDECESSOR = λp. ADD p (−1) — the representation's payoff: where the
 * naturals' PREDECESSOR runs a pair-fold over the whole numeral, the
 * integers' is one cheap addition, because −1 exists to add.
 */
export const PREDECESSOR = Lam('p', App(ADD, Var(0), fromInteger(-1)));

/**
 * MULTIPLY = λp q. p (λa b. q (λc d. PAIR (ac + bd) (ad + bc))) —
 * (a − b)(c − d) expanded, the signs sorting the four products into the
 * two components. No normalization needed.
 */
export const MULTIPLY = Lam(
  'p',
  'q',
  App(
    Var(1),
    Lam(
      'a',
      'b',
      App(
        Var(2),
        Lam(
          'c',
          'd',
          App(
            PAIR,
            App(
              NATURAL.ADD,
              App(NATURAL.MULTIPLY, Var(3), Var(1)),
              App(NATURAL.MULTIPLY, Var(2), Var(0)),
            ),
            App(
              NATURAL.ADD,
              App(NATURAL.MULTIPLY, Var(3), Var(0)),
              App(NATURAL.MULTIPLY, Var(2), Var(1)),
            ),
          ),
        ),
      ),
    ),
  ),
);

/**
 * EXPONENT = λp q. q (λc d. (c ∸ d) (MULTIPLY p) 1) — iterate "multiply
 * by p" starting from 1, (c ∸ d) times. The naturals' monus turns the
 * exponent into its positive part, so a negative exponent truncates to
 * zero iterations and answers 1: p^(c−d) leaves the integers when
 * c − d < 0, the same way naturals' SUBTRACT saturates rather than leave
 * the naturals.
 */
export const EXPONENT = Lam(
  'p',
  'q',
  App(
    Var(0),
    Lam(
      'c',
      'd',
      App(
        App(NATURAL.SUBTRACT, Var(1), Var(0)),
        App(MULTIPLY, Var(3)),
        fromInteger(1),
      ),
    ),
  ),
);

/**
 * DIVIDE = λp q. (NORMALIZE p) (λa b. (NORMALIZE q) (λc d.
 *   IF (XOR (IS_ZERO b) (IS_ZERO d))
 *      (PAIR ZERO ((a + b) ÷ (c + d)))
 *      (PAIR ((a + b) ÷ (c + d)) ZERO)))
 * — divide the magnitudes, then place the sign. NORMALIZE zeroes one
 * component, so a + b is the magnitude and a non-zero second component
 * marks a negative; XOR of the two zero-checks is "signs differ". This
 * is truncated division (round toward zero), the JS convention: −7 ÷ 2
 * is −3, not floor's −4. Inherits the naturals' divergence on a zero
 * divisor.
 */
export const DIVIDE = Lam(
  'p',
  'q',
  App(
    App(NORMALIZE, Var(1)),
    Lam(
      'a',
      'b',
      App(
        App(NORMALIZE, Var(2)),
        Lam(
          'c',
          'd',
          App(
            IF,
            App(
              XOR,
              App(NATURAL.IS_ZERO, Var(2)),
              App(NATURAL.IS_ZERO, Var(0)),
            ),
            App(
              PAIR,
              NATURAL.ZERO,
              App(
                NATURAL.DIVIDE,
                App(NATURAL.ADD, Var(3), Var(2)),
                App(NATURAL.ADD, Var(1), Var(0)),
              ),
            ),
            App(
              PAIR,
              App(
                NATURAL.DIVIDE,
                App(NATURAL.ADD, Var(3), Var(2)),
                App(NATURAL.ADD, Var(1), Var(0)),
              ),
              NATURAL.ZERO,
            ),
          ),
        ),
      ),
    ),
  ),
);

/**
 * MODULO = λp q. (NORMALIZE p) (λa b. (NORMALIZE q) (λc d.
 *   IF (IS_ZERO b)
 *      (PAIR ((a + b) mod (c + d)) ZERO)
 *      (PAIR ZERO ((a + b) mod (c + d)))))
 * — the remainder of the magnitudes, carrying the dividend's sign (the
 * JS convention, and DIVIDE's truncation partner: together they keep
 * p = q · (p ÷ q) + (p mod q)).
 */
export const MODULO = Lam(
  'p',
  'q',
  App(
    App(NORMALIZE, Var(1)),
    Lam(
      'a',
      'b',
      App(
        App(NORMALIZE, Var(2)),
        Lam(
          'c',
          'd',
          App(
            IF,
            App(NATURAL.IS_ZERO, Var(2)),
            App(
              PAIR,
              App(
                NATURAL.MODULO,
                App(NATURAL.ADD, Var(3), Var(2)),
                App(NATURAL.ADD, Var(1), Var(0)),
              ),
              NATURAL.ZERO,
            ),
            App(
              PAIR,
              NATURAL.ZERO,
              App(
                NATURAL.MODULO,
                App(NATURAL.ADD, Var(3), Var(2)),
                App(NATURAL.ADD, Var(1), Var(0)),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);

/** ABSOLUTE = λp. p (λa b. IF (a ≤ b) (PAIR b a) p) — negate the negatives. */
export const ABSOLUTE = Lam(
  'p',
  App(
    Var(0),
    Lam(
      'a',
      'b',
      App(
        IF,
        App(NATURAL.LESSER_OR_EQUAL, Var(1), Var(0)),
        App(PAIR, Var(0), Var(1)),
        Var(2),
      ),
    ),
  ),
);

/** LESSER = λp q. IS_NEGATIVE (p − q). */
export const LESSER = Lam(
  'p',
  'q',
  App(IS_NEGATIVE, App(SUBTRACT, Var(1), Var(0))),
);

/** GREATER = λp q. IS_NEGATIVE (q − p). */
export const GREATER = Lam(
  'p',
  'q',
  App(IS_NEGATIVE, App(SUBTRACT, Var(0), Var(1))),
);

export const LESSER_OR_EQUAL = Lam(
  'p',
  'q',
  App(NOT, App(GREATER, Var(1), Var(0))),
);

export const GREATER_OR_EQUAL = Lam(
  'p',
  'q',
  App(NOT, App(LESSER, Var(1), Var(0))),
);

/**
 * EQUALS = λp q. p (λa b. q (λc d. EQUALS (a + d) (b + c))) — cross-add:
 * a − b = c − d iff a + d = b + c, so different spellings of the same
 * value compare equal without normalizing.
 */
export const EQUALS = Lam(
  'p',
  'q',
  App(
    Var(1),
    Lam(
      'a',
      'b',
      App(
        Var(2),
        Lam(
          'c',
          'd',
          App(
            NATURAL.EQUALS,
            App(NATURAL.ADD, Var(3), Var(0)),
            App(NATURAL.ADD, Var(2), Var(1)),
          ),
        ),
      ),
    ),
  ),
);

export const NOT_EQUALS = Lam('p', 'q', App(NOT, App(EQUALS, Var(1), Var(0))));

/**
 * Display-time narrowing: recognize an already-reduced term as an integer,
 * or null. Nested narrowing in action — readPair takes the value apart,
 * readNatural reads each component, and the difference is computed in the
 * host, so non-canonical spellings like (3, 1) read back as 2 directly.
 */
export function readInteger(term: Term): number | null {
  const pair = readPair(term);
  if (pair === null) return null;
  const first = NATURAL.readNatural(pair.first);
  const second = NATURAL.readNatural(pair.second);
  if (first === null || second === null) return null;
  return first - second;
}
