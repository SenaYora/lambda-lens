import { expect, test } from 'vitest';

import { reduce } from '../../../../reduction';
import { printTerm, toNamed } from '../../../../syntax';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../../term';
import { FALSE, TRUE } from '../../booleans';
import {
  ADD,
  DIVIDE,
  EIGHT,
  EQUALS,
  EXPONENT,
  FIVE,
  fromNatural,
  GREATER,
  GREATER_OR_EQUAL,
  IS_ZERO,
  LESSER,
  LESSER_OR_EQUAL,
  MODULO,
  MULTIPLY,
  NINE,
  NOT_EQUALS,
  ONE,
  PREDECESSOR,
  readNatural,
  SIX,
  SUBTRACT,
  SUCCESSOR,
  THREE,
  TWO,
  ZERO,
} from '../naturals';

// A Church numeral n is λf. λx. f (f … (f x)) with n applications of f —
// the same two-lambda shell for every n, indices 1 = f and 0 = x
// throughout the body.

// Comparisons pay the full pair-fold price (EQUALS 2 3 alone costs 122
// steps), so the budget here is roomier than in the boolean suite.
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

test('ZERO is λf. λx. x — zero applications of f', () => {
  expect(alphaEquivalent(ZERO, Lam('f', 'x', Var(0)))).toBe(true);
});

test('fromNatural(3) is λf. λx. f (f (f x))', () => {
  expect(
    alphaEquivalent(
      fromNatural(3),
      Lam('f', 'x', App(Var(1), App(Var(1), App(Var(1), Var(0))))),
    ),
  ).toBe(true);
});

test('fromNatural rejects anything but a non-negative integer', () => {
  expect(() => fromNatural(-1)).toThrow();
  expect(() => fromNatural(1.5)).toThrow();
});

// A numeral must be closed: toNamed with no freeNames errors on any
// escaping index, so it doubles as a closedness check.
test('numerals are closed terms and print in the textbook form', () => {
  const named = toNamed(TWO);
  expect(named.ok).toBe(true);
  if (!named.ok) return;
  expect(printTerm(named.term)).toBe('λf. λx. f (f x)');
});

test('numerals of different values are not alpha-equivalent', () => {
  expect(alphaEquivalent(TWO, THREE)).toBe(false);
});

test('SUCCESSOR 2 reduces to 3 in exactly 3 steps', () => {
  expectReduction(App(SUCCESSOR, TWO), THREE, 3);
});

test('ADD 2 3 reduces to 5 in exactly 6 steps', () => {
  expectReduction(App(ADD, TWO, THREE), FIVE, 6);
});

// IS_ZERO runs the numeral with the constant-FALSE step function over a
// TRUE start value. Normal order discards nested stamps unevaluated, so
// the cost is 4 steps for EVERY non-zero numeral, not O(n).
test('IS_ZERO answers TRUE for ZERO and FALSE for anything else', () => {
  expectReduction(App(IS_ZERO, ZERO), TRUE, 3);
  expectReduction(App(IS_ZERO, ONE), FALSE, 4);
  expectReduction(App(IS_ZERO, NINE), FALSE, 4);
});

test('MULTIPLY 2 3 reduces to 6', () => {
  expectReduction(App(MULTIPLY, TWO, THREE), SIX, 7);
  expectReduction(App(MULTIPLY, ZERO, THREE), ZERO, 3);
});

test('EXPONENT 2 3 reduces to 8', () => {
  expectReduction(App(EXPONENT, TWO, THREE), fromNatural(8), 16);
});

test('PREDECESSOR peels one application off, saturating at ZERO', () => {
  expectReduction(App(PREDECESSOR, THREE), TWO, 36);
  expectReduction(App(PREDECESSOR, ZERO), ZERO, 9);
});

// The step counts here are the honest price of the pair-fold: SUBTRACT
// runs the whole PREDECESSOR machinery once per unit subtracted.
test('SUBTRACT is monus: it saturates at ZERO', () => {
  expectReduction(App(SUBTRACT, THREE, TWO), ONE, 66);
  expectReduction(App(SUBTRACT, TWO, THREE), ZERO, 55);
});

test('LESSER_OR_EQUAL compares through monus', () => {
  expectReduction(App(LESSER_OR_EQUAL, TWO, THREE), TRUE, 60);
  expectReduction(App(LESSER_OR_EQUAL, THREE, TWO), FALSE, 56);
  expectReduction(App(LESSER_OR_EQUAL, THREE, THREE), TRUE, 87);
});

test('EQUALS is two LESSER_OR_EQUAL checks combined with AND', () => {
  expectReduction(App(EQUALS, TWO, TWO), TRUE, 108);
  expectReduction(App(EQUALS, TWO, THREE), FALSE, 122);
});

test('GREATER_OR_EQUAL is LESSER_OR_EQUAL with the arguments swapped', () => {
  expectReduction(App(GREATER_OR_EQUAL, THREE, TWO), TRUE, 62);
  expectReduction(App(GREATER_OR_EQUAL, TWO, THREE), FALSE, 58);
  expectReduction(App(GREATER_OR_EQUAL, THREE, THREE), TRUE, 89);
});

test('LESSER is strict: NOT (n ≤ m)', () => {
  expectReduction(App(LESSER, TWO, THREE), TRUE, 61);
  expectReduction(App(LESSER, THREE, TWO), FALSE, 65);
  expectReduction(App(LESSER, THREE, THREE), FALSE, 92);
});

test('GREATER is strict: NOT (m ≤ n)', () => {
  expectReduction(App(GREATER, THREE, TWO), TRUE, 61);
  expectReduction(App(GREATER, TWO, THREE), FALSE, 65);
  expectReduction(App(GREATER, THREE, THREE), FALSE, 92);
});

test('NOT_EQUALS is NOT (EQUALS m n)', () => {
  expectReduction(App(NOT_EQUALS, TWO, THREE), TRUE, 127);
  expectReduction(App(NOT_EQUALS, TWO, TWO), FALSE, 113);
});

// The Y-loop pays LESSER + SUBTRACT per round, and both scale with the
// dividend — 17 ÷ 2 runs nine rounds for over ten thousand steps. The
// budgets here are sized accordingly.
test('DIVIDE is floor division by repeated subtraction', () => {
  expectReduction(App(DIVIDE, FIVE, THREE), ONE, 335, 1000);
  expectReduction(App(DIVIDE, fromNatural(10), FIVE), TWO, 1534, 5000);
  expectReduction(App(DIVIDE, fromNatural(17), TWO), EIGHT, 10259, 20000);
  expectReduction(App(DIVIDE, TWO, FIVE), ZERO, 71);
});

test('MODULO is the same loop keeping the remainder', () => {
  expectReduction(App(MODULO, FIVE, THREE), TWO, 474);
  expectReduction(App(MODULO, fromNatural(17), TWO), ONE, 11883, 20000);
  expectReduction(App(MODULO, fromNatural(10), FIVE), ZERO, 2146, 5000);
  expectReduction(App(MODULO, TWO, FIVE), TWO, 71);
});

test('DIVIDE and MODULO by ZERO diverge: the budget runs out', () => {
  expect(reduce(App(DIVIDE, FIVE, ZERO), { maxSteps: 500 }).outcome).toBe(
    'budget-exhausted',
  );
  expect(reduce(App(MODULO, FIVE, ZERO), { maxSteps: 500 }).outcome).toBe(
    'budget-exhausted',
  );
});

test('readNatural counts the f-spine of a numeral', () => {
  expect(readNatural(fromNatural(0))).toBe(0);
  expect(readNatural(fromNatural(1))).toBe(1);
  expect(readNatural(fromNatural(9))).toBe(9);
});

test('readNatural narrows a reduced result back to a number', () => {
  const trace = reduce(App(ADD, TWO, THREE), { maxSteps: 500 });
  expect(trace.outcome).toBe('normal-form');
  expect(readNatural(trace.result)).toBe(5);
});

test('readNatural rejects anything that is not a numeral normal form', () => {
  expect(readNatural(TRUE)).toBeNull(); // body ends at Var(1), not x
  expect(readNatural(SUCCESSOR)).toBeNull(); // unreduced operator shape
  expect(readNatural(Var(0))).toBeNull();
});

// FALSE and ZERO are the same term, so both recognizers accept it —
// mirror of the readBoolean(ZERO) test in the boolean suite.
test('readNatural reads FALSE as 0 — the FALSE/ZERO coincidence', () => {
  expect(readNatural(FALSE)).toBe(0);
});
