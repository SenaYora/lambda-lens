import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import {
  AND,
  EQUALS,
  FALSE,
  fromBoolean,
  IF,
  NOT,
  NOT_EQUALS,
  OR,
  readBoolean,
  TRUE,
  XOR,
} from '../booleans';
import { naturals } from '../numbers';

// TRUE and FALSE are selectors, so their shape is fixed. The combinators
// built on them have several correct definitions — those are checked
// behaviorally through the reducer, so any correct variant passes. The
// step counts pin the cost of OUR definitions: a step is one beta
// contraction, and changing a definition changes its trace length.

function expectReduction(term: Term, expected: Term, steps: number): void {
  const trace = reduce(term, { maxSteps: 100 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(steps);
  expect(alphaEquivalent(trace.result, expected)).toBe(true);
}

test('TRUE is λa. λb. a — selects the first argument', () => {
  expect(alphaEquivalent(TRUE, Lam('a', 'b', Var(1)))).toBe(true);
});

test('FALSE is λa. λb. b — selects the second argument', () => {
  expect(alphaEquivalent(FALSE, Lam('a', 'b', Var(0)))).toBe(true);
});

// Classic coincidence: λa. λb. b and λf. λx. x are the same term.
test('FALSE is alpha-equivalent to Church zero', () => {
  expect(alphaEquivalent(FALSE, naturals.ZERO)).toBe(true);
});

test('NOT truth table', () => {
  expectReduction(App(NOT, TRUE), FALSE, 3);
  expectReduction(App(NOT, FALSE), TRUE, 3);
});

test('AND truth table', () => {
  expectReduction(App(AND, TRUE, TRUE), TRUE, 4);
  expectReduction(App(AND, TRUE, FALSE), FALSE, 4);
  expectReduction(App(AND, FALSE, TRUE), FALSE, 4);
  expectReduction(App(AND, FALSE, FALSE), FALSE, 4);
});

test('OR truth table', () => {
  expectReduction(App(OR, TRUE, TRUE), TRUE, 4);
  expectReduction(App(OR, TRUE, FALSE), TRUE, 4);
  expectReduction(App(OR, FALSE, TRUE), TRUE, 4);
  expectReduction(App(OR, FALSE, FALSE), FALSE, 4);
});

// XOR = λa b. a (NOT b) b: when a is TRUE the taken branch still contains
// NOT b to compute (3 extra steps); when a is FALSE that branch is
// discarded unevaluated.
test('XOR truth table', () => {
  expectReduction(App(XOR, TRUE, TRUE), FALSE, 7);
  expectReduction(App(XOR, TRUE, FALSE), TRUE, 7);
  expectReduction(App(XOR, FALSE, TRUE), TRUE, 4);
  expectReduction(App(XOR, FALSE, FALSE), FALSE, 4);
});

// EQUALS = λa b. a b (NOT b) is XNOR — XOR with the branches swapped, so
// the NOT-b cost lands on the FALSE rows instead of the TRUE rows.
test('EQUALS truth table', () => {
  expectReduction(App(EQUALS, TRUE, TRUE), TRUE, 4);
  expectReduction(App(EQUALS, TRUE, FALSE), FALSE, 4);
  expectReduction(App(EQUALS, FALSE, TRUE), FALSE, 7);
  expectReduction(App(EQUALS, FALSE, FALSE), TRUE, 7);
});

test('NOT_EQUALS is XOR itself — the same term, not a copy', () => {
  expect(NOT_EQUALS).toBe(XOR);
});

test('IF selects the branch named by the condition', () => {
  // then is the free Var(0), else the free Var(1).
  expectReduction(App(IF, TRUE, Var(0), Var(1)), Var(0), 5);
  expectReduction(App(IF, FALSE, Var(0), Var(1)), Var(1), 5);
});

test('"else if" is an IF chained as the else term', () => {
  // IF FALSE a (IF TRUE b c) falls through to the second condition.
  const chained = App(IF, FALSE, Var(0), App(IF, TRUE, Var(1), Var(2)));
  expectReduction(chained, Var(1), 10);
});

test('fromBoolean builds the matching constant', () => {
  expect(fromBoolean(true)).toBe(TRUE);
  expect(fromBoolean(false)).toBe(FALSE);
});

test('readBoolean recognizes the two constants and nothing else', () => {
  expect(readBoolean(TRUE)).toBe(true);
  expect(readBoolean(FALSE)).toBe(false);
  expect(readBoolean(naturals.TWO)).toBeNull();
  expect(readBoolean(NOT)).toBeNull();
  expect(readBoolean(Var(0))).toBeNull();
});

// FALSE and ZERO are the same term, so both recognizers accept it.
// Readback reports shape; the display layer picks which reading to show.
test('readBoolean reads ZERO as false — the FALSE/ZERO coincidence', () => {
  expect(readBoolean(naturals.ZERO)).toBe(false);
});
