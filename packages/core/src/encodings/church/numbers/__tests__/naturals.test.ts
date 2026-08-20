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

// Comparisons run PREDECESSOR once per unit subtracted (EQUALS 2 3 alone
// costs 63 steps), so the budget here is roomier than in the boolean suite.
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
  expectReduction(App(PREDECESSOR, THREE), TWO, 11);
  expectReduction(App(PREDECESSOR, ZERO), ZERO, 4);
});

// The step counts here are the honest price of monus: SUBTRACT runs the
// whole PREDECESSOR fold once per unit subtracted.
test('SUBTRACT is monus: it saturates at ZERO', () => {
  expectReduction(App(SUBTRACT, THREE, TWO), ONE, 24);
  expectReduction(App(SUBTRACT, TWO, THREE), ZERO, 24);
});

test('LESSER_OR_EQUAL compares through monus', () => {
  expectReduction(App(LESSER_OR_EQUAL, TWO, THREE), TRUE, 29);
  expectReduction(App(LESSER_OR_EQUAL, THREE, TWO), FALSE, 28);
  expectReduction(App(LESSER_OR_EQUAL, THREE, THREE), TRUE, 36);
});

test('EQUALS is two LESSER_OR_EQUAL checks combined with AND', () => {
  expectReduction(App(EQUALS, TWO, TWO), TRUE, 56);
  expectReduction(App(EQUALS, TWO, THREE), FALSE, 63);
});

test('GREATER_OR_EQUAL is LESSER_OR_EQUAL with the arguments swapped', () => {
  expectReduction(App(GREATER_OR_EQUAL, THREE, TWO), TRUE, 31);
  expectReduction(App(GREATER_OR_EQUAL, TWO, THREE), FALSE, 30);
  expectReduction(App(GREATER_OR_EQUAL, THREE, THREE), TRUE, 38);
});

test('LESSER is strict: NOT (n ≤ m)', () => {
  expectReduction(App(LESSER, TWO, THREE), TRUE, 33);
  expectReduction(App(LESSER, THREE, TWO), FALSE, 34);
  expectReduction(App(LESSER, THREE, THREE), FALSE, 41);
});

test('GREATER is strict: NOT (m ≤ n)', () => {
  expectReduction(App(GREATER, THREE, TWO), TRUE, 33);
  expectReduction(App(GREATER, TWO, THREE), FALSE, 34);
  expectReduction(App(GREATER, THREE, THREE), FALSE, 41);
});

test('NOT_EQUALS is NOT (EQUALS m n)', () => {
  expectReduction(App(NOT_EQUALS, TWO, THREE), TRUE, 68);
  expectReduction(App(NOT_EQUALS, TWO, TWO), FALSE, 61);
});

// The Y-loop pays LESSER + SUBTRACT per round, and both scale with the
// dividend — 17 ÷ 2 runs nine rounds for over ten thousand steps. The
// budgets here are sized accordingly.
test('DIVIDE is floor division by repeated subtraction', () => {
  expectReduction(App(DIVIDE, FIVE, THREE), ONE, 147, 1000);
  expectReduction(App(DIVIDE, fromNatural(10), FIVE), TWO, 484, 5000);
  expectReduction(App(DIVIDE, fromNatural(17), TWO), EIGHT, 2833, 20000);
  expectReduction(App(DIVIDE, TWO, FIVE), ZERO, 43);
});

test('MODULO is the same loop keeping the remainder', () => {
  expectReduction(App(MODULO, FIVE, THREE), TWO, 187);
  expectReduction(App(MODULO, fromNatural(17), TWO), ONE, 3225, 20000);
  expectReduction(App(MODULO, fromNatural(10), FIVE), ZERO, 646, 5000);
  expectReduction(App(MODULO, TWO, FIVE), TWO, 43);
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
