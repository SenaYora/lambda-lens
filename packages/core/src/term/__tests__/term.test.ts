import { expect, test } from 'vitest';

import { alphaEquivalent, App, Lam, Var } from '../term';

test('terms differing only in display hints are alpha-equivalent', () => {
  const idX = Lam('x', Var(0));
  const idY = Lam('y', Var(0));
  expect(alphaEquivalent(idX, idY)).toBe(true);
});

test('terms with different structure are not alpha-equivalent', () => {
  const id = Lam('x', Var(0));
  const selfApply = Lam('x', App(Var(0), Var(0)));
  expect(alphaEquivalent(id, selfApply)).toBe(false);
});

test('terms with the same shape but different indices differ', () => {
  const inner = Lam('x', Lam('y', Var(0)));
  const outer = Lam('x', Lam('y', Var(1)));
  expect(alphaEquivalent(inner, outer)).toBe(false);
});

test('variadic Lam curries right: λm n. body is λm. λn. body', () => {
  expect(Lam('m', 'n', Var(1))).toEqual(Lam('m', Lam('n', Var(1))));
});

test('variadic App curries left: f a b is (f a) b', () => {
  expect(App(Var(0), Var(1), Var(2))).toEqual(App(App(Var(0), Var(1)), Var(2)));
});

test('variadic constructors build Church two like the notation', () => {
  const spelled = Lam('f', Lam('x', App(Var(1), App(Var(1), Var(0)))));
  expect(Lam('f', 'x', App(Var(1), App(Var(1), Var(0))))).toEqual(spelled);
});
