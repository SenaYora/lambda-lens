import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import { FALSE, TRUE } from '../booleans';
import {
  APPEND,
  CONS,
  FILTER,
  FOLD,
  fromArray,
  HEAD,
  IS_EMPTY,
  LENGTH,
  MAP,
  NIL,
  readList,
  TAIL,
} from '../lists';
import {
  ADD,
  fromNatural,
  IS_ZERO,
  readNatural,
  SUCCESSOR,
} from '../numbers/naturals';

function expectReduction(term: Term, expected: Term, steps: number): void {
  const trace = reduce(term, { maxSteps: 100 });
  expect(trace.outcome).toBe('normal-form');
  expect(trace.steps).toHaveLength(steps);
  expect(alphaEquivalent(trace.result, expected)).toBe(true);
}

function normalForm(term: Term, maxSteps = 1000): Term {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  return trace.result;
}

test('NIL is λc n. n — the same term as FALSE and ZERO', () => {
  expect(alphaEquivalent(NIL, Lam('c', 'n', Var(0)))).toBe(true);
  expect(alphaEquivalent(NIL, FALSE)).toBe(true);
  expect(alphaEquivalent(NIL, fromNatural(0))).toBe(true);
});

test('CONS x NIL reduces to λc n. c x n', () => {
  expectReduction(App(CONS, Var(0), NIL), fromArray([Var(0)]), 4);
});

// A list folds itself: [a, b] c n hands c each element right to left.
test('the list [a, b] applied to c and n reduces to c a (c b n)', () => {
  expectReduction(
    App(fromArray([Var(0), Var(1)]), Var(2), Var(3)),
    App(Var(2), Var(0), App(Var(2), Var(1), Var(3))),
    2,
  );
});

// fromArray builds the VALUE the CONS chain reaches, with no steps spent.
test('fromArray builds what CONS x (CONS y NIL) reduces to', () => {
  const chain = App(CONS, Var(0), App(CONS, Var(1), NIL));
  const trace = reduce(chain, { maxSteps: 100 });
  expect(trace.outcome).toBe('normal-form');
  expect(alphaEquivalent(trace.result, fromArray([Var(0), Var(1)]))).toBe(true);
});

test('IS_EMPTY NIL is TRUE, IS_EMPTY [x] is FALSE', () => {
  expectReduction(App(IS_EMPTY, NIL), TRUE, 3);
  expectReduction(App(IS_EMPTY, fromArray([Var(0)])), FALSE, 5);
});

// Normal order discards the Ω in HEAD's base value before reducing it —
// the diverging branch costs nothing when it is not needed.
test('HEAD [x, y] selects x without touching the Ω', () => {
  expectReduction(App(HEAD, fromArray([Var(0), Var(1)])), Var(0), 5);
});

test('HEAD NIL diverges — an empty list has no head', () => {
  const trace = reduce(App(HEAD, NIL), { maxSteps: 50 });
  expect(trace.outcome).toBe('budget-exhausted');
});

test('TAIL [x, y, z] rebuilds [y, z]', () => {
  const tail = normalForm(App(TAIL, fromArray([Var(0), Var(1), Var(2)])));
  expect(alphaEquivalent(tail, fromArray([Var(1), Var(2)]))).toBe(true);
});

test('TAIL NIL is NIL — truncated like PREDECESSOR ZERO', () => {
  expect(alphaEquivalent(normalForm(App(TAIL, NIL)), NIL)).toBe(true);
});

test('LENGTH counts cells and ignores their contents', () => {
  const three = normalForm(App(LENGTH, fromArray([Var(0), Var(1), Var(2)])));
  expect(readNatural(three)).toBe(3);
  expect(readNatural(normalForm(App(LENGTH, NIL)))).toBe(0);
});

test('APPEND [x] [y] is [x, y], and APPEND NIL l is l', () => {
  const joined = normalForm(
    App(APPEND, fromArray([Var(0)]), fromArray([Var(1)])),
  );
  expect(alphaEquivalent(joined, fromArray([Var(0), Var(1)]))).toBe(true);
  const untouched = normalForm(App(APPEND, NIL, fromArray([Var(0)])));
  expect(alphaEquivalent(untouched, fromArray([Var(0)]))).toBe(true);
});

test('MAP SUCCESSOR over [1, 2] is [2, 3] — no Y combinator involved', () => {
  const mapped = normalForm(
    App(MAP, SUCCESSOR, fromArray([fromNatural(1), fromNatural(2)])),
  );
  const items = readList(mapped);
  expect(items).not.toBeNull();
  if (!items) return;
  expect(items.map(readNatural)).toEqual([2, 3]);
});

test('FILTER IS_ZERO over [0, 1, 0] keeps [0, 0]', () => {
  const zeros = normalForm(
    App(
      FILTER,
      IS_ZERO,
      fromArray([fromNatural(0), fromNatural(1), fromNatural(0)]),
    ),
  );
  const items = readList(zeros);
  expect(items).not.toBeNull();
  if (!items) return;
  expect(items.map(readNatural)).toEqual([0, 0]);
});

test('FOLD ADD 0 over [1, 2, 3] is 6', () => {
  const sum = normalForm(
    App(
      FOLD,
      ADD,
      fromNatural(0),
      fromArray([fromNatural(1), fromNatural(2), fromNatural(3)]),
    ),
  );
  expect(readNatural(sum)).toBe(6);
});

test('readList returns the elements with their indices restored', () => {
  const items = readList(fromArray([Var(0), Var(1)]));
  expect(items).toEqual([Var(0), Var(1)]);
});

test('readList reads the empty list, and fromArray([]) is NIL', () => {
  expect(alphaEquivalent(fromArray([]), NIL)).toBe(true);
  expect(readList(NIL)).toEqual([]);
});

test('readList rejects non-lists', () => {
  // TRUE's body is a bare variable, neither the base value nor a spine.
  expect(readList(TRUE)).toBeNull();
  expect(readList(Var(0))).toBeNull();
  // An element mentioning a binder cannot leave the binders' scope.
  expect(readList(Lam('c', 'n', App(Var(1), Var(0), Var(0))))).toBeNull();
  // A numeral above zero applies c to a spine, not to an element.
  expect(readList(fromNatural(2))).toBeNull();
});

// The FALSE/ZERO pun gains a third reading: a list is a numeral whose
// applications carry payloads, so the empty ones coincide exactly.
test('readList(ZERO) is [] and readNatural(NIL) is 0', () => {
  expect(readList(fromNatural(0))).toEqual([]);
  expect(readNatural(NIL)).toBe(0);
});
