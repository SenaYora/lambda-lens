import { expect, test } from 'vitest';

import { reduce } from '../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../term';
import { churchEncoding as enc } from '../church';

// Conformance laws for the Encoding contract, exercised the way the
// transpiler will: through the bundle only, never through the church/
// files directly. Exact step counts are pinned in the per-module suites;
// this suite asserts the reduce-then-read-back laws.

function normalForm(term: Term, maxSteps = 500): Term {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  return trace.result;
}

test('boolean truth tables survive the fromBoolean/readBoolean roundtrip', () => {
  const { AND, EQUALS, NOT_EQUALS, OR, fromBoolean, readBoolean } =
    enc.booleans;
  for (const a of [true, false]) {
    for (const b of [true, false]) {
      const and = normalForm(App(AND, fromBoolean(a), fromBoolean(b)));
      expect(readBoolean(and)).toBe(a && b);
      const or = normalForm(App(OR, fromBoolean(a), fromBoolean(b)));
      expect(readBoolean(or)).toBe(a || b);
      const equal = normalForm(App(EQUALS, fromBoolean(a), fromBoolean(b)));
      expect(readBoolean(equal)).toBe(a === b);
      const unequal = normalForm(
        App(NOT_EQUALS, fromBoolean(a), fromBoolean(b)),
      );
      expect(readBoolean(unequal)).toBe(a !== b);
    }
  }
});

test('natural arithmetic survives the fromNatural/readNatural roundtrip', () => {
  const { ADD, EXPONENT, fromNatural, readNatural } = enc.naturals;
  const added = normalForm(App(ADD, fromNatural(2), fromNatural(3)));
  expect(readNatural(added)).toBe(5);
  const powered = normalForm(App(EXPONENT, fromNatural(2), fromNatural(3)));
  expect(readNatural(powered)).toBe(8);
});

test('SUBTRACT is monus through the bundle: 2 − 3 reads back as 0', () => {
  const { SUBTRACT, fromNatural, readNatural } = enc.naturals;
  const result = normalForm(App(SUBTRACT, fromNatural(2), fromNatural(3)));
  expect(readNatural(result)).toBe(0);
});

// Cross-type law: a natural comparison produces a boolean the boolean
// recognizer can read — the two bundles agree on what a boolean is.
test('EQUALS produces a readable boolean', () => {
  const { EQUALS, fromNatural } = enc.naturals;
  const equal = normalForm(App(EQUALS, fromNatural(2), fromNatural(2)));
  expect(enc.booleans.readBoolean(equal)).toBe(true);
  const unequal = normalForm(App(EQUALS, fromNatural(2), fromNatural(3)));
  expect(enc.booleans.readBoolean(unequal)).toBe(false);
});

test('derived comparisons produce readable booleans', () => {
  const { GREATER, GREATER_OR_EQUAL, LESSER, NOT_EQUALS, fromNatural } =
    enc.naturals;
  const { readBoolean } = enc.booleans;
  const compare = (op: Term, m: number, n: number): boolean | null =>
    readBoolean(normalForm(App(op, fromNatural(m), fromNatural(n))));
  expect(compare(LESSER, 2, 3)).toBe(true);
  expect(compare(LESSER, 3, 3)).toBe(false);
  expect(compare(GREATER, 3, 2)).toBe(true);
  expect(compare(GREATER, 3, 3)).toBe(false);
  expect(compare(GREATER_OR_EQUAL, 3, 3)).toBe(true);
  expect(compare(GREATER_OR_EQUAL, 2, 3)).toBe(false);
  expect(compare(NOT_EQUALS, 2, 3)).toBe(true);
  expect(compare(NOT_EQUALS, 2, 2)).toBe(false);
});

test('integer arithmetic survives the fromInteger/readInteger roundtrip', () => {
  const { ADD, SUBTRACT, MULTIPLY, EXPONENT, fromInteger, readInteger } =
    enc.integers;
  expect(
    readInteger(normalForm(App(ADD, fromInteger(2), fromInteger(-3)))),
  ).toBe(-1);
  // Real subtraction: where the naturals' monus saturated to 0.
  expect(
    readInteger(normalForm(App(SUBTRACT, fromInteger(2), fromInteger(3)))),
  ).toBe(-1);
  expect(
    readInteger(normalForm(App(MULTIPLY, fromInteger(-2), fromInteger(3)))),
  ).toBe(-6);
  expect(
    readInteger(normalForm(App(EXPONENT, fromInteger(-2), fromInteger(3)))),
  ).toBe(-8);
});

test('DIVIDE and MODULO read back through both number bundles', () => {
  const { DIVIDE, MODULO, fromNatural, readNatural } = enc.naturals;
  expect(
    readNatural(
      normalForm(App(DIVIDE, fromNatural(17), fromNatural(2)), 20000),
    ),
  ).toBe(8);
  expect(
    readNatural(normalForm(App(MODULO, fromNatural(5), fromNatural(3)), 1000)),
  ).toBe(2);
  const { fromInteger, readInteger } = enc.integers;
  expect(
    readInteger(
      normalForm(
        App(enc.integers.DIVIDE, fromInteger(-7), fromInteger(2)),
        5000,
      ),
    ),
  ).toBe(-3);
  expect(
    readInteger(
      normalForm(
        App(enc.integers.MODULO, fromInteger(-7), fromInteger(2)),
        5000,
      ),
    ),
  ).toBe(-1);
});

test('integer comparisons produce readable booleans', () => {
  const { LESSER, fromInteger } = enc.integers;
  const { readBoolean } = enc.booleans;
  expect(
    readBoolean(normalForm(App(LESSER, fromInteger(-3), fromInteger(2)))),
  ).toBe(true);
  expect(
    readBoolean(normalForm(App(LESSER, fromInteger(2), fromInteger(-3)))),
  ).toBe(false);
});

test('pairs built with fromPair select and read back', () => {
  const { FIRST, SECOND, PAIR_SHUFFLE, fromPair, readPair } = enc.pairs;
  const pair = fromPair(Var(0), Var(1));
  expect(alphaEquivalent(normalForm(App(FIRST, pair)), Var(0))).toBe(true);
  expect(alphaEquivalent(normalForm(App(SECOND, pair)), Var(1))).toBe(true);
  const swapped = readPair(normalForm(App(PAIR_SHUFFLE, pair)));
  expect(swapped).not.toBeNull();
  if (!swapped) return;
  expect(alphaEquivalent(swapped.first, Var(1))).toBe(true);
  expect(alphaEquivalent(swapped.second, Var(0))).toBe(true);
});

test('list pipeline survives the fromArray/readList roundtrip', () => {
  const { FILTER, FOLD, MAP, fromArray, readList } = enc.lists;
  const { ADD, IS_ZERO, SUCCESSOR, fromNatural, readNatural } = enc.naturals;
  const numbers = fromArray([fromNatural(0), fromNatural(1), fromNatural(2)]);
  const mapped = readList(normalForm(App(MAP, SUCCESSOR, numbers), 2000));
  expect(mapped).not.toBeNull();
  if (!mapped) return;
  expect(mapped.map(readNatural)).toEqual([1, 2, 3]);
  const filtered = readList(normalForm(App(FILTER, IS_ZERO, numbers), 2000));
  expect(filtered).not.toBeNull();
  if (!filtered) return;
  expect(filtered.map(readNatural)).toEqual([0]);
  const summed = normalForm(App(FOLD, ADD, fromNatural(0), numbers), 2000);
  expect(readNatural(summed)).toBe(3);
});

// Cross-type laws: LENGTH produces a numeral the natural recognizer can
// read, IS_EMPTY a boolean the boolean recognizer can read.
test('LENGTH and IS_EMPTY read back through the other bundles', () => {
  const { IS_EMPTY, LENGTH, NIL, fromArray } = enc.lists;
  const list = fromArray([Var(0), Var(1)]);
  expect(enc.naturals.readNatural(normalForm(App(LENGTH, list)))).toBe(2);
  expect(enc.booleans.readBoolean(normalForm(App(IS_EMPTY, NIL)))).toBe(true);
  expect(enc.booleans.readBoolean(normalForm(App(IS_EMPTY, list)))).toBe(false);
});

// Object law: a method invoked through the bundle receives the object
// as self, and an update is visible to methods written before it.
test('objects invoke with self and update with late binding', () => {
  const { field, fromMethods, invoke, readObject, update } = enc.objects;
  const { ADD, fromNatural, readNatural } = enc.naturals;
  const doubleX = Lam(
    'self',
    App(ADD, App(invoke(0, 2), Var(0)), App(invoke(0, 2), Var(0))),
  );
  const box = fromMethods([field(fromNatural(3)), doubleX]);
  expect(readNatural(normalForm(App(invoke(1, 2), box)))).toBe(6);
  const grown = App(update(0, 2), box, field(fromNatural(5)));
  expect(readNatural(normalForm(App(invoke(1, 2), grown)))).toBe(10);
  const read = readObject(normalForm(grown));
  expect(read).not.toBeNull();
  if (!read) return;
  expect(read).toHaveLength(2);
});

// Nested narrowing composes: a pair of numerals reads back component by
// component — the shape the integer encoding will rely on.
test('readPair components narrow further with readNatural', () => {
  const { fromPair, readPair } = enc.pairs;
  const { fromNatural, readNatural } = enc.naturals;
  const read = readPair(fromPair(fromNatural(2), fromNatural(3)));
  expect(read).not.toBeNull();
  if (!read) return;
  expect(readNatural(read.first)).toBe(2);
  expect(readNatural(read.second)).toBe(3);
});

// Control law: WHILE through the bundle iterates a state-to-state body
// until the condition reads FALSE — here counting a natural down to 0.
test('WHILE loops a natural down to zero through the bundle', () => {
  const { WHILE } = enc.control;
  const { IS_ZERO, PREDECESSOR, fromNatural, readNatural } = enc.naturals;
  const cond = Lam('n', App(enc.booleans.NOT, App(IS_ZERO, Var(0))));
  const looped = normalForm(
    App(WHILE, cond, PREDECESSOR, fromNatural(3)),
    2000,
  );
  expect(readNatural(looped)).toBe(0);
});
