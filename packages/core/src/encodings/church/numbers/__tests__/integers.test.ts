import { expect, test } from 'vitest';

import { reduce } from '../../../../reduction';
import { alphaEquivalent, App, type Term, Var } from '../../../../term';
import { FALSE, TRUE } from '../../booleans';
import { fromPair } from '../../pairs';
import {
  ABSOLUTE,
  ADD,
  DIVIDE,
  EQUALS,
  EXPONENT,
  fromInteger,
  GREATER,
  GREATER_OR_EQUAL,
  IS_NEGATIVE,
  IS_POSITIVE,
  IS_ZERO,
  LESSER,
  LESSER_OR_EQUAL,
  MODULO,
  MULTIPLY,
  NEGATE,
  NORMALIZE,
  NOT_EQUALS,
  PREDECESSOR,
  readInteger,
  SUBTRACT,
  SUCCESSOR,
} from '../integers';
import { EIGHT, FIVE, ONE, SIX, THREE, TWO, ZERO } from '../naturals';

// An integer is a pair of naturals (p, n) encoding p − n: the difference
// representation. The same value has many spellings — (3, 1) and (2, 0)
// both mean 2 — so operators never require canonical inputs, and results
// are asserted against the exact (possibly non-canonical) pair they build.

function expectReduction(
  term: Term,
  expected: Term,
  steps: number,
  maxSteps = 500,
): void {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(steps);
  expect(alphaEquivalent(trace.result, expected)).toBe(true);
}

// fromInteger builds the pair VALUE directly — a normal form, zero steps.
test('fromInteger builds (n, 0) for positives and (0, −n) for negatives', () => {
  expect(alphaEquivalent(fromInteger(2), fromPair(TWO, ZERO))).toBe(true);
  expect(alphaEquivalent(fromInteger(-3), fromPair(ZERO, THREE))).toBe(true);
  expect(alphaEquivalent(fromInteger(0), fromPair(ZERO, ZERO))).toBe(true);
});

test('fromInteger rejects non-integers', () => {
  expect(() => fromInteger(1.5)).toThrow();
  expect(() => fromInteger(NaN)).toThrow();
});

test('NORMALIZE collapses a pair to its canonical spelling', () => {
  expectReduction(
    App(NORMALIZE, fromPair(THREE, ONE)),
    fromPair(TWO, ZERO),
    79,
  );
  expectReduction(
    App(NORMALIZE, fromPair(ONE, THREE)),
    fromPair(ZERO, TWO),
    94,
  );
  expectReduction(App(NORMALIZE, fromPair(TWO, ZERO)), fromPair(TWO, ZERO), 25);
});

test('NEGATE swaps the components — it is PAIR_SHUFFLE in disguise', () => {
  expectReduction(App(NEGATE, fromInteger(2)), fromPair(ZERO, TWO), 6);
  expectReduction(App(NEGATE, fromInteger(-3)), fromPair(THREE, ZERO), 6);
});

test('IS_ZERO holds exactly when both components agree', () => {
  expectReduction(App(IS_ZERO, fromInteger(0)), TRUE, 26);
  // Non-canonical zero is still zero.
  expectReduction(App(IS_ZERO, fromPair(TWO, TWO)), TRUE, 110);
  expectReduction(App(IS_ZERO, fromInteger(2)), FALSE, 18);
});

// Strict sign predicates: zero is neither negative nor positive.
test('IS_NEGATIVE is strict', () => {
  expectReduction(App(IS_NEGATIVE, fromInteger(-2)), TRUE, 17);
  expectReduction(App(IS_NEGATIVE, fromInteger(0)), FALSE, 16);
  expectReduction(App(IS_NEGATIVE, fromInteger(2)), FALSE, 34);
});

test('IS_POSITIVE is strict', () => {
  expectReduction(App(IS_POSITIVE, fromInteger(2)), TRUE, 17);
  expectReduction(App(IS_POSITIVE, fromInteger(0)), FALSE, 16);
  expectReduction(App(IS_POSITIVE, fromInteger(-2)), FALSE, 34);
});

test('ADD is componentwise: (a,b) + (c,d) = (a+c, b+d)', () => {
  expectReduction(
    App(ADD, fromInteger(2), fromInteger(3)),
    fromPair(FIVE, ZERO),
    22,
  );
  // 2 + (−3) stays the honest non-canonical (2, 3) — value −1.
  expectReduction(
    App(ADD, fromInteger(2), fromInteger(-3)),
    fromPair(TWO, THREE),
    22,
  );
});

test('SUBTRACT is ADD of the negation — real subtraction, not monus', () => {
  // 2 − 3 = (2, 3), a genuine −1 where the naturals' monus saturated to 0.
  expectReduction(
    App(SUBTRACT, fromInteger(2), fromInteger(3)),
    fromPair(TWO, THREE),
    30,
  );
  expectReduction(
    App(SUBTRACT, fromInteger(3), fromInteger(2)),
    fromPair(THREE, TWO),
    30,
  );
});

test('SUCCESSOR adds one', () => {
  expectReduction(App(SUCCESSOR, fromInteger(2)), fromPair(THREE, ZERO), 23);
  // −1 + 1 lands on the non-canonical zero (1, 1).
  expectReduction(App(SUCCESSOR, fromInteger(-1)), fromPair(ONE, ONE), 23);
});

// One cheap ADD — no pair-fold. The naturals pay 36 steps to peel THREE;
// the integers pay a flat 23 for any value, because −1 exists to add.
test('PREDECESSOR is ADD of minus one', () => {
  expectReduction(App(PREDECESSOR, fromInteger(2)), fromPair(TWO, ONE), 23);
  // 0 − 1 is a genuine −1, where the naturals saturate to ZERO.
  expectReduction(App(PREDECESSOR, fromInteger(0)), fromPair(ZERO, ONE), 23);
});

// (a−b)(c−d) = (ac+bd) − (ad+bc): expand the product and the signs sort
// the four terms into the two components — no normalization needed.
test('MULTIPLY cross-multiplies the components', () => {
  expectReduction(
    App(MULTIPLY, fromInteger(2), fromInteger(3)),
    fromPair(SIX, ZERO),
    42,
  );
  expectReduction(
    App(MULTIPLY, fromInteger(-2), fromInteger(3)),
    fromPair(ZERO, SIX),
    42,
  );
  expectReduction(
    App(MULTIPLY, fromInteger(-2), fromInteger(-3)),
    fromPair(SIX, ZERO),
    42,
  );
});

test('EXPONENT iterates MULTIPLY, truncating negative exponents', () => {
  expectReduction(
    App(EXPONENT, fromInteger(2), fromInteger(3)),
    fromPair(EIGHT, ZERO),
    265,
  );
  expectReduction(
    App(EXPONENT, fromInteger(-2), fromInteger(3)),
    fromPair(ZERO, EIGHT),
    265,
  );
  expectReduction(
    App(EXPONENT, fromInteger(2), fromInteger(0)),
    fromPair(ONE, ZERO),
    11,
  );
  // p^negative leaves the integers, so the exponent's monus truncates to
  // zero iterations and the answer is 1 — the integers' cousin of the
  // naturals' saturating SUBTRACT.
  expectReduction(
    App(EXPONENT, fromInteger(2), fromInteger(-2)),
    fromPair(ONE, ZERO),
    29,
  );
});

// Truncated division rounds toward zero, so every sign combination of
// ±7 ÷ ±2 answers ±3 — the JS convention, where floor would give −4.
test('DIVIDE truncates toward zero in all four sign combinations', () => {
  expectReduction(
    App(DIVIDE, fromInteger(7), fromInteger(2)),
    fromPair(THREE, ZERO),
    1252,
    5000,
  );
  expectReduction(
    App(DIVIDE, fromInteger(-7), fromInteger(2)),
    fromPair(ZERO, THREE),
    1316,
    5000,
  );
  expectReduction(
    App(DIVIDE, fromInteger(7), fromInteger(-2)),
    fromPair(ZERO, THREE),
    1276,
    5000,
  );
  expectReduction(
    App(DIVIDE, fromInteger(-7), fromInteger(-2)),
    fromPair(THREE, ZERO),
    1340,
    5000,
  );
});

// The remainder takes the dividend's sign — truncation's partner, so
// p = q · (p ÷ q) + (p mod q) holds: −7 = 2 · (−3) + (−1).
test('MODULO carries the dividend sign', () => {
  expectReduction(
    App(MODULO, fromInteger(7), fromInteger(2)),
    fromPair(ONE, ZERO),
    1591,
    5000,
  );
  expectReduction(
    App(MODULO, fromInteger(-7), fromInteger(2)),
    fromPair(ZERO, ONE),
    1658,
    5000,
  );
  expectReduction(
    App(MODULO, fromInteger(7), fromInteger(-2)),
    fromPair(ONE, ZERO),
    1610,
    5000,
  );
  expectReduction(
    App(MODULO, fromInteger(-7), fromInteger(-2)),
    fromPair(ZERO, ONE),
    1677,
    5000,
  );
});

test('ABSOLUTE negates exactly the negatives', () => {
  expectReduction(App(ABSOLUTE, fromInteger(-3)), fromPair(THREE, ZERO), 47);
  expectReduction(App(ABSOLUTE, fromInteger(2)), fromPair(TWO, ZERO), 19);
  expectReduction(App(ABSOLUTE, fromInteger(0)), fromPair(ZERO, ZERO), 20);
});

test('LESSER is IS_NEGATIVE of the difference', () => {
  expectReduction(App(LESSER, fromInteger(-3), fromInteger(2)), TRUE, 47);
  expectReduction(App(LESSER, fromInteger(3), fromInteger(2)), FALSE, 99);
  expectReduction(App(LESSER, fromInteger(2), fromInteger(2)), FALSE, 90);
});

test('GREATER is LESSER with the arguments swapped', () => {
  expectReduction(App(GREATER, fromInteger(3), fromInteger(-2)), TRUE, 47);
  expectReduction(App(GREATER, fromInteger(2), fromInteger(3)), FALSE, 99);
  expectReduction(App(GREATER, fromInteger(2), fromInteger(2)), FALSE, 90);
});

test('LESSER_OR_EQUAL is NOT GREATER', () => {
  expectReduction(
    App(LESSER_OR_EQUAL, fromInteger(2), fromInteger(3)),
    TRUE,
    104,
  );
  expectReduction(
    App(LESSER_OR_EQUAL, fromInteger(2), fromInteger(2)),
    TRUE,
    95,
  );
  expectReduction(
    App(LESSER_OR_EQUAL, fromInteger(3), fromInteger(2)),
    FALSE,
    100,
  );
});

test('GREATER_OR_EQUAL is NOT LESSER', () => {
  expectReduction(
    App(GREATER_OR_EQUAL, fromInteger(3), fromInteger(2)),
    TRUE,
    104,
  );
  expectReduction(
    App(GREATER_OR_EQUAL, fromInteger(2), fromInteger(2)),
    TRUE,
    95,
  );
  expectReduction(
    App(GREATER_OR_EQUAL, fromInteger(2), fromInteger(3)),
    FALSE,
    100,
  );
});

// EQUALS cross-adds — a + d = b + c — so it never needs canonical inputs.
test('EQUALS compares across spellings of the same value', () => {
  expectReduction(App(EQUALS, fromInteger(2), fromInteger(2)), TRUE, 140);
  expectReduction(App(EQUALS, fromInteger(2), fromInteger(-2)), FALSE, 34);
  // (3, 1) is a non-canonical 2 and still compares equal to (2, 0).
  expectReduction(App(EQUALS, fromPair(THREE, ONE), fromInteger(2)), TRUE, 212);
});

test('NOT_EQUALS is NOT EQUALS', () => {
  expectReduction(App(NOT_EQUALS, fromInteger(2), fromInteger(3)), TRUE, 159);
  expectReduction(App(NOT_EQUALS, fromInteger(2), fromInteger(2)), FALSE, 145);
});

test('readInteger narrows any spelling back to a host number', () => {
  expect(readInteger(fromInteger(2))).toBe(2);
  expect(readInteger(fromInteger(-3))).toBe(-3);
  expect(readInteger(fromInteger(0))).toBe(0);
  // The difference is computed in the host, so no NORMALIZE is needed.
  expect(readInteger(fromPair(ONE, THREE))).toBe(-2);
});

test('readInteger narrows a reduced result', () => {
  const trace = reduce(App(SUBTRACT, fromInteger(2), fromInteger(3)), {
    maxSteps: 500,
  });
  expect(trace.outcome).toBe('normal-form');
  expect(readInteger(trace.result)).toBe(-1);
});

test('readInteger rejects anything that is not a pair of numerals', () => {
  expect(readInteger(TRUE)).toBeNull(); // not a pair shape
  expect(readInteger(Var(0))).toBeNull();
  expect(readInteger(fromPair(TRUE, ZERO))).toBeNull(); // component not a numeral
});
