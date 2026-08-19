import { expect, test } from 'vitest';

import { IDENTITY, naturals, OMEGA, TRUE, Y } from '../../encodings';
import { alphaEquivalent, App, Lam, Var } from '../../term';
import { reduce } from '../reduce';
import { applyBetaAt } from '../step';

test('(λx. x) y reaches y in one step', () => {
  const trace = reduce(App(IDENTITY, Var(0)), { maxSteps: 10 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(1);
  expect(trace.steps[0]?.redex).toEqual([]);
  expect(trace.result).toEqual(Var(0));
});

test('(λx. y) Ω converges in one step: the divergent argument is discarded', () => {
  const trace = reduce(App(Lam('x', Var(1)), OMEGA), { maxSteps: 10 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(1);
  expect(trace.result).toEqual(Var(0));
});

test('TRUE p q selects p, with the expected trace', () => {
  // p is the free Var(0), q the free Var(1).
  const trace = reduce(App(TRUE, Var(0), Var(1)), { maxSteps: 10 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps.map(s => s.redex)).toEqual([['fn'], []]);
  expect(trace.result).toEqual(Var(0));
});

test('Ω exhausts the budget, reproducing itself at every step', () => {
  const trace = reduce(OMEGA, { maxSteps: 10 });
  expect(trace.outcome).toBe('budget-exhausted');
  expect(trace.steps).toHaveLength(10);
  for (const step of trace.steps) {
    expect(step.redex).toEqual([]);
    expect(alphaEquivalent(step.after, OMEGA)).toBe(true);
  }
});

test('SUCCESSOR 2 normalizes to 3', () => {
  const trace = reduce(App(naturals.SUCCESSOR, naturals.TWO), { maxSteps: 20 });
  expect(trace.outcome).toBe('normal-form');
  expect(alphaEquivalent(trace.result, naturals.THREE)).toBe(true);
});

test('Y g unfolds toward g (g (g …)) and exhausts a small budget', () => {
  const trace = reduce(App(Y, Var(0)), { maxSteps: 3 });
  expect(trace.outcome).toBe('budget-exhausted');
  // Each unfolding wraps one more application of the free g around the
  // previous term.
  const second = trace.steps[1];
  expect(
    second && alphaEquivalent(second.after, App(Var(0), second.before)),
  ).toBe(true);
});

test('ADD 2 3 normalizes to 5', () => {
  const trace = reduce(App(naturals.ADD, naturals.TWO, naturals.THREE), {
    maxSteps: 50,
  });
  expect(trace.outcome).toBe('normal-form');
  expect(alphaEquivalent(trace.result, naturals.FIVE)).toBe(true);
});

test('every step is individually replayable and consecutive steps chain', () => {
  const trace = reduce(App(naturals.ADD, naturals.TWO, naturals.THREE), {
    maxSteps: 50,
  });
  expect(trace.steps.length).toBeGreaterThan(0);
  trace.steps.forEach((step, i) => {
    expect(applyBetaAt(step.before, step.redex)).toEqual({
      ok: true,
      term: step.after,
    });
    const next = trace.steps[i + 1];
    if (next) expect(next.before).toBe(step.after);
  });
});
