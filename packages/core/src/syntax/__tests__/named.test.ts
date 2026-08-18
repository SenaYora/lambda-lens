import { expect, test } from 'vitest';

import { NamedApp, NamedLam, NamedVar } from '../named';

test('variadic NamedLam curries right: λm n. body is λm. λn. body', () => {
  expect(NamedLam('m', 'n', NamedVar('m'))).toEqual(
    NamedLam('m', NamedLam('n', NamedVar('m'))),
  );
});

test('variadic NamedApp curries left: f a b is (f a) b', () => {
  const [f, a, b] = [NamedVar('f'), NamedVar('a'), NamedVar('b')];
  expect(NamedApp(f, a, b)).toEqual(NamedApp(NamedApp(f, a), b));
});
