import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import { OMEGA } from '../../combinators';
import { FALSE, NOT, TRUE } from '../booleans';
import { WHILE } from '../control';
import { naturals } from '../numbers';
import { FIRST, PAIR, SECOND } from '../pairs';

const { FIVE, IS_ZERO, PREDECESSOR, SUCCESSOR, THREE, TWO, ZERO } = naturals;

// Loops pay Y-unfolding plus a full comparison per iteration, so the
// budget is far roomier than the arithmetic suites. Step counts still pin
// the cost of OUR definitions, as everywhere else.
function expectReduction(term: Term, expected: Term, steps: number): void {
  const trace = reduce(term, { maxSteps: 2000 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(steps);
  expect(alphaEquivalent(trace.result, expected)).toBe(true);
}

// The stop is the FALSE selector discarding the branch that contains the
// recursive call: with a body that diverges if ever reduced (Ω), a
// condition that is immediately FALSE must return the state untouched —
// proof the untaken branch is thrown away unreduced, not evaluated.
test('WHILE with a FALSE condition runs zero iterations and never touches the body', () => {
  const term = App(WHILE, Lam('_', FALSE), Lam('_', OMEGA), FIVE);
  expectReduction(term, FIVE, 9);
});

// Worked example — add(2, 3) as the countdown loop
//   while (b != 0) { a = a + 1; b = b - 1 }
// with the two mutable locals threaded as state = PAIR a b:
//   (2,3) → (3,2) → (4,1) → (5,0) → cond FALSE → exit, FIRST reads 5.
test('WHILE computes 2 + 3 by increment/decrement over a pair state', () => {
  const cond = Lam('p', App(NOT, App(IS_ZERO, App(SECOND, Var(0)))));
  const body = Lam(
    'p',
    App(
      PAIR,
      App(SUCCESSOR, App(FIRST, Var(0))),
      App(PREDECESSOR, App(SECOND, Var(0))),
    ),
  );
  const term = App(FIRST, App(WHILE, cond, body, App(PAIR, TWO, THREE)));
  const trace = reduce(term, { maxSteps: 2000 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(304);
  expect(naturals.readNatural(trace.result)).toBe(5);
});

// Divergence is normal: a condition that never turns FALSE keeps
// selecting the recursive branch, and the budget — not the reducer —
// ends the run.
test('WHILE with a TRUE condition exhausts the budget, not the reducer', () => {
  const term = App(WHILE, Lam('_', TRUE), Lam('s', Var(0)), ZERO);
  const trace = reduce(term, { maxSteps: 50 });
  expect(trace.outcome).toBe('budget-exhausted');
});
