import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, Lam, type Term, Var } from '../../../term';
import { IDENTITY } from '../../combinators';
import { TRUE } from '../booleans';
import { ADD, fromNatural, readNatural, SUCCESSOR } from '../numbers/naturals';
import {
  field,
  fromMethods,
  invoke,
  readObject,
  selector,
  update,
} from '../objects';

function normalForm(term: Term, maxSteps = 2000): Term {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  return trace.result;
}

// point = { x: 2, y: 3, sum() { return this.x + this.y } } at width 3.
// SUM is a pre-method: it receives the whole object and invokes its own
// slots — self-application, no fixed point anywhere.
const SUM = Lam(
  'self',
  App(ADD, App(invoke(0, 3), Var(0)), App(invoke(1, 3), Var(0))),
);
const point = fromMethods([field(fromNatural(2)), field(fromNatural(3)), SUM]);

test('selector i w is λm₀…m_{w−1}. mᵢ', () => {
  expect(alphaEquivalent(selector(0, 3), Lam('a', 'b', 'c', Var(2)))).toBe(
    true,
  );
  expect(alphaEquivalent(selector(2, 3), Lam('a', 'b', 'c', Var(0)))).toBe(
    true,
  );
  // Width 2 collapses to the pair selectors: TRUE picks the first slot.
  expect(alphaEquivalent(selector(0, 2), TRUE)).toBe(true);
});

test('slots outside the width are caller bugs', () => {
  expect(() => selector(3, 3)).toThrow(/slot/);
  expect(() => selector(-1, 2)).toThrow(/slot/);
  expect(() => invoke(0, 0)).toThrow(/slot/);
  expect(() => update(2, 2)).toThrow(/slot/);
});

test('invoke on a field slot answers the stored value', () => {
  expect(readNatural(normalForm(App(invoke(0, 3), point)))).toBe(2);
  expect(readNatural(normalForm(App(invoke(1, 3), point)))).toBe(3);
});

test('a method receives the object as self: point.sum() is 5', () => {
  expect(readNatural(normalForm(App(invoke(2, 3), point)))).toBe(5);
});

test('update replaces one slot and keeps the others', () => {
  const moved = normalForm(App(update(1, 3), point, field(fromNatural(7))));
  expect(readNatural(normalForm(App(invoke(0, 3), moved)))).toBe(2);
  expect(readNatural(normalForm(App(invoke(1, 3), moved)))).toBe(7);
});

// Late binding — the property self-application buys: SUM was written
// once, before the update, yet sees the updated y because invoke hands
// it the object it is invoked on.
test('a method invoked after update sees the new object: sum is 9', () => {
  const moved = App(update(1, 3), point, field(fromNatural(7)));
  expect(readNatural(normalForm(App(invoke(2, 3), moved)))).toBe(9);
});

// counter = { count: 0, inc() { return {...this, count: this.count + 1} } }
// — a method that returns an updated object, self-reference and
// functional update composing with no Y combinator.
test('a self-updating counter increments twice', () => {
  const INC = Lam(
    'self',
    App(update(0, 2), Var(0), field(App(SUCCESSOR, App(invoke(0, 2), Var(0))))),
  );
  const counter = fromMethods([field(fromNatural(0)), INC]);
  const bumped = App(invoke(1, 2), App(invoke(1, 2), counter));
  expect(readNatural(normalForm(App(invoke(0, 2), bumped)))).toBe(2);
});

test('readObject returns the pre-methods with their indices restored', () => {
  const preMethods = [field(Var(0)), Lam('self', Var(1))];
  const read = readObject(fromMethods(preMethods));
  expect(read).not.toBeNull();
  if (!read) return;
  expect(read).toHaveLength(2);
  read.forEach((preMethod, slot) => {
    const expected = preMethods[slot];
    expect(expected).toBeDefined();
    if (!expected) return;
    expect(alphaEquivalent(preMethod, expected)).toBe(true);
  });
});

test('readObject narrows what update reduces to', () => {
  const moved = normalForm(App(update(1, 3), point, field(fromNatural(7))));
  const read = readObject(moved);
  expect(read).not.toBeNull();
  if (!read) return;
  expect(read).toHaveLength(3);
});

test('fromMethods([]) is the empty object λs. s', () => {
  expect(alphaEquivalent(fromMethods([]), IDENTITY)).toBe(true);
  expect(readObject(IDENTITY)).toEqual([]);
});

test('readObject rejects non-objects', () => {
  expect(readObject(Var(0))).toBeNull();
  // TRUE's body is a lambda, not a selector application spine.
  expect(readObject(TRUE)).toBeNull();
  // A pre-method mentioning the selector cannot leave the binder's scope.
  expect(readObject(Lam('s', App(Var(0), Var(0))))).toBeNull();
  // The spine's head must be the selector itself.
  expect(
    readObject(Lam('s', App(Lam('x', Var(0)), Lam('_', Var(1))))),
  ).toBeNull();
});
