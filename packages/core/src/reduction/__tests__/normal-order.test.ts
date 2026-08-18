import { expect, test } from 'vitest';

import { IDENTITY, OMEGA } from '../../encodings';
import { App, Lam, Var } from '../../term';
import { normalOrder } from '../normal-order';

test('finds a redex at the root', () => {
  expect(normalOrder.findRedex(App(IDENTITY, Var(0)))).toEqual([]);
});

test('picks the outermost redex, not one inside the argument', () => {
  // (λ. 1) Ω: contracting at the root discards Ω unevaluated; a strategy
  // that looked inside the argument first would loop there forever.
  expect(normalOrder.findRedex(App(Lam('x', Var(1)), OMEGA))).toEqual([]);
});

test('searches fn before arg (leftmost)', () => {
  const redexIn = (t: Var) => App(IDENTITY, t);
  const term = App(App(Var(0), redexIn(Var(1))), redexIn(Var(2)));
  expect(normalOrder.findRedex(term)).toEqual(['fn', 'arg']);
});

test('descends under a lambda to reach the full normal form', () => {
  expect(normalOrder.findRedex(Lam('y', App(IDENTITY, Var(0))))).toEqual([
    'body',
  ]);
});

test('returns null on a normal form', () => {
  const churchTwo = Lam('f', Lam('x', App(Var(1), App(Var(1), Var(0)))));
  expect(normalOrder.findRedex(churchTwo)).toBe(null);
  expect(normalOrder.findRedex(Var(0))).toBe(null);
});
