import { expect, test } from 'vitest';

import {
  freeVariables,
  IrApp,
  IrFix,
  IrInt,
  IrLam,
  IrPrim,
  IrVar,
} from '../ir';

const span = { start: 0, end: 1 };

test('a factory builds a tagged node carrying its span', () => {
  expect(IrVar('x', span)).toEqual({ kind: 'var', name: 'x', span });
});

test('IrInt rejects a non-integer value', () => {
  expect(() => IrInt(1.5, span)).toThrow('safe integer');
});

test('freeVariables reports occurrences in order of appearance', () => {
  const ir = IrApp(IrVar('a', span), IrVar('b', span), span);
  expect(freeVariables(ir).map(variable => variable.name)).toEqual(['a', 'b']);
});

test('a lambda parameter binds its variable in the body', () => {
  const ir = IrLam('x', IrApp(IrVar('x', span), IrVar('y', span), span), span);
  expect(freeVariables(ir).map(variable => variable.name)).toEqual(['y']);
});

test('a fix name binds inside its body', () => {
  expect(freeVariables(IrFix('f', IrVar('f', span), span))).toEqual([]);
});

test('primitives and literals have no free variables', () => {
  expect(
    freeVariables(IrApp(IrPrim('add', span), IrInt(1, span), span)),
  ).toEqual([]);
});
