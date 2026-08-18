import { expect, test } from 'vitest';

import { App, Lam, Var } from '../../term';
import { shift, substitute } from '../substitution';

test('shift moves indices that reach outside and leaves bound ones', () => {
  // λ. 0 1: 0 is bound by the lambda itself, 1 reaches outside it.
  const term = Lam('x', App(Var(0), Var(1)));
  expect(shift(term, 1)).toEqual(Lam('x', App(Var(0), Var(2))));
});

test('shift leaves indices below the cutoff untouched', () => {
  expect(shift(App(Var(0), Var(1)), 2, 1)).toEqual(App(Var(0), Var(3)));
});

test('substitute replaces index 0 with the argument', () => {
  // (λ. 0) a → a
  expect(substitute(Var(0), Var(4))).toEqual(Var(4));
});

test('substitute decrements indices that pointed past the removed binder', () => {
  // Body 1 reached past the contracted binder; with that binder gone the
  // same target is one step closer.
  expect(substitute(Var(1), Var(9))).toEqual(Var(0));
});

test('substitute shifts the argument as it moves under binders', () => {
  // Body λ. 1: the substituted occurrence sits under one extra lambda, so
  // a free argument index must grow by 1 to keep pointing outside.
  expect(substitute(Lam('y', Var(1)), Var(3))).toEqual(Lam('y', Var(4)));
});

test('substitute leaves variables bound inside the body alone', () => {
  // Body λ. 0: that 0 belongs to the inner lambda, not the contracted one.
  expect(substitute(Lam('y', Var(0)), Var(3))).toEqual(Lam('y', Var(0)));
});
