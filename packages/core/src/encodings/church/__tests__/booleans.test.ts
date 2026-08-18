import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import { AND, FALSE, IF, NOT, OR, TRUE, XOR } from '../booleans';
import { ZERO } from '../numerals';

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
  expect(alphaEquivalent(FALSE, ZERO)).toBe(true);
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
