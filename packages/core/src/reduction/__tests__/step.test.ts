import { expect, test } from 'vitest';

import { IDENTITY } from '../../encodings';
import { App, Lam, Var } from '../../term';
import { normalOrder } from '../normal-order';
import { applyBetaAt, stepOnce } from '../step';

test('applyBetaAt contracts a redex at a nested path', () => {
  const term = Lam('y', App(IDENTITY, Var(1)));
  expect(applyBetaAt(term, ['body'])).toEqual({
    ok: true,
    term: Lam('y', Var(1)),
  });
});

test('applyBetaAt reports a path that walks off the term', () => {
  expect(applyBetaAt(IDENTITY, ['fn'])).toEqual({
    ok: false,
    error: { kind: 'invalid-path', path: ['fn'] },
  });
});

test('applyBetaAt reports a valid path to a non-redex', () => {
  expect(applyBetaAt(App(Var(0), Var(1)), [])).toEqual({
    ok: false,
    error: { kind: 'not-a-redex', path: [] },
  });
});

test('stepOnce packages before, redex and after', () => {
  const before = App(IDENTITY, Var(3));
  expect(stepOnce(before, normalOrder)).toEqual({
    before,
    redex: [],
    after: Var(3),
  });
});

test('stepOnce returns null on a normal form', () => {
  expect(stepOnce(IDENTITY, normalOrder)).toBe(null);
});
