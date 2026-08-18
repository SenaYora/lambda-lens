import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { printTerm, toNamed } from '../../../syntax';
import { alphaEquivalent, App, Lam, Var } from '../../../term';
import { ADD, FIVE, INTEGER, SUCCESSOR, THREE, TWO, ZERO } from '../numerals';

// A Church numeral n is λf. λx. f (f … (f x)) with n applications of f —
// the same two-lambda shell for every n, indices 1 = f and 0 = x
// throughout the body.

test('ZERO is λf. λx. x — zero applications of f', () => {
  expect(alphaEquivalent(ZERO, Lam('f', 'x', Var(0)))).toBe(true);
});

test('INTEGER(3) is λf. λx. f (f (f x))', () => {
  expect(
    alphaEquivalent(
      INTEGER(3),
      Lam('f', 'x', App(Var(1), App(Var(1), App(Var(1), Var(0))))),
    ),
  ).toBe(true);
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

// A step is one beta contraction. SUCC 2 costs exactly 3: consume SUCC's
// binder, then TWO f, then the inner application, leaving f (f (f x)).
test('SUCCESSOR 2 reduces to 3 in exactly 3 steps', () => {
  const trace = reduce(App(SUCCESSOR, TWO), { maxSteps: 20 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(3);
  expect(alphaEquivalent(trace.result, THREE)).toBe(true);
});

test('ADD 2 3 reduces to 5 in exactly 6 steps', () => {
  const trace = reduce(App(ADD, TWO, THREE), { maxSteps: 50 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(6);
  expect(alphaEquivalent(trace.result, FIVE)).toBe(true);
});
