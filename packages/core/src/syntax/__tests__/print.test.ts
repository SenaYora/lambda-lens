import { expect, test } from 'vitest';

import { NamedApp, NamedLam, NamedVar } from '../named';
import { printTerm } from '../print';

test('lambda bodies extend to the right without parentheses', () => {
  const term = NamedLam(
    'f',
    NamedLam('x', NamedApp(NamedVar('f'), NamedVar('x'))),
  );
  expect(printTerm(term)).toBe('λf. λx. f x');
});

test('application is left-associative', () => {
  const term = NamedApp(NamedApp(NamedVar('x'), NamedVar('y')), NamedVar('z'));
  expect(printTerm(term)).toBe('x y z');
});

test('a right-nested application argument keeps its parentheses', () => {
  const term = NamedApp(NamedVar('x'), NamedApp(NamedVar('y'), NamedVar('z')));
  expect(printTerm(term)).toBe('x (y z)');
});

test('a lambda applied to an argument is parenthesized', () => {
  const term = NamedApp(NamedLam('x', NamedVar('x')), NamedVar('y'));
  expect(printTerm(term)).toBe('(λx. x) y');
});
