import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import { TRUE } from '../booleans';
import {
  FIRST,
  fromPair,
  PAIR,
  PAIR_SHUFFLE,
  readPair,
  SECOND,
} from '../pairs';

function expectReduction(term: Term, expected: Term, steps: number): void {
  const trace = reduce(term, { maxSteps: 100 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(steps);
  expect(alphaEquivalent(trace.result, expected)).toBe(true);
}

test('PAIR is λa b s. s a b — data first, selector last', () => {
  expect(
    alphaEquivalent(PAIR, Lam('a', 'b', 's', App(Var(0), Var(2), Var(1)))),
  ).toBe(true);
});

// PAIR x y is a value: a function waiting for its selector. The free x
// and y (indices 0 and 1) shift by one under the remaining λs binder.
test('PAIR x y reduces to λs. s x y', () => {
  expectReduction(
    App(PAIR, Var(0), Var(1)),
    Lam('s', App(Var(0), Var(1), Var(2))),
    2,
  );
});

test('FIRST (PAIR x y) selects x', () => {
  expectReduction(App(FIRST, App(PAIR, Var(0), Var(1))), Var(0), 6);
});

test('SECOND (PAIR x y) selects y', () => {
  expectReduction(App(SECOND, App(PAIR, Var(0), Var(1))), Var(1), 6);
});

test('pairs nest: FIRST (SECOND (PAIR x (PAIR y z))) selects y', () => {
  const nested = App(PAIR, Var(0), App(PAIR, Var(1), Var(2)));
  expectReduction(App(FIRST, App(SECOND, nested)), Var(1), 12);
});

test('PAIR_SHUFFLE swaps the components', () => {
  const shuffled = App(PAIR_SHUFFLE, App(PAIR, Var(0), Var(1)));
  expectReduction(App(FIRST, shuffled), Var(1), 12);
});

// fromPair builds the VALUE λs. s x y directly — the exact normal form
// PAIR x y reaches after its 2 steps, with no steps spent.
test('fromPair builds what PAIR x y reduces to', () => {
  const built = fromPair(Var(0), Var(1));
  const trace = reduce(App(PAIR, Var(0), Var(1)), { maxSteps: 100 });
  expect(trace.steps).toHaveLength(2);
  expect(alphaEquivalent(built, trace.result)).toBe(true);
});

test('readPair returns the components with their indices restored', () => {
  const read = readPair(fromPair(Var(0), Var(1)));
  expect(read).not.toBeNull();
  if (!read) return;
  expect(alphaEquivalent(read.first, Var(0))).toBe(true);
  expect(alphaEquivalent(read.second, Var(1))).toBe(true);
});

test('readPair rejects non-pairs', () => {
  // TRUE's body is a bare variable, not a selector application spine.
  expect(readPair(TRUE)).toBeNull();
  // A component mentioning the selector cannot leave the binder's scope.
  expect(readPair(Lam('s', App(Var(0), Var(0), Var(0))))).toBeNull();
  expect(readPair(Var(0))).toBeNull();
});
