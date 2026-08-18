import { expect, test } from 'vitest';

import { reduce } from '../../reduction';
import { alphaEquivalent, App, Var } from '../../term';
import { THETA, Y } from '../combinators';

// The two fixed-point combinators unfold differently, and a trace shows it:
// Θ g literally rebuilds Θ g inside the unfolding; Y g never rebuilds Y g,
// it wraps g around a stable core instead.

test('Θ g reduces to g (Θ g) — the exact term reappears', () => {
  const trace = reduce(App(THETA, Var(0)), { maxSteps: 2 });
  const after = trace.steps[1]?.after;
  expect(
    after !== undefined &&
      alphaEquivalent(after, App(Var(0), App(THETA, Var(0)))),
  ).toBe(true);
});

test('Y g wraps g around a core that is not Y g itself', () => {
  const trace = reduce(App(Y, Var(0)), { maxSteps: 2 });
  const after = trace.steps[1]?.after;
  expect(
    after !== undefined && alphaEquivalent(after, App(Var(0), App(Y, Var(0)))),
  ).toBe(false);
  // It is g applied to the term reached after step one.
  const core = trace.steps[0]?.after;
  expect(
    after !== undefined &&
      core !== undefined &&
      alphaEquivalent(after, App(Var(0), core)),
  ).toBe(true);
});
