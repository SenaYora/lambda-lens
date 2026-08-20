import { expect, test } from 'vitest';

import { javascriptToIr } from '../javascript';

test('a small program transpiles to IR', () => {
  const result = javascriptToIr('const x = 2; x + 1');
  expect(result).toMatchObject({
    ok: true,
    ir: {
      kind: 'app',
      fn: {
        kind: 'lam',
        param: 'x',
        body: {
          kind: 'app',
          fn: {
            kind: 'app',
            fn: { kind: 'prim', op: 'add' },
            arg: { kind: 'var', name: 'x' },
          },
          arg: { kind: 'int', value: 1 },
        },
      },
      arg: { kind: 'int', value: 2 },
    },
  });
});

test('a syntax error comes back as a parse-error result', () => {
  const result = javascriptToIr('const = 1');
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.kind).toBe('parse-error');
});

test('an unsupported construct comes back as a result, not a throw', () => {
  const result = javascriptToIr('1.5');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'non-integer literal 1.5',
    },
  });
});

test('=== on booleans comes back as the boolean equality prim', () => {
  const result = javascriptToIr('const x = true; x === false');
  expect(result).toMatchObject({
    ok: true,
    ir: {
      kind: 'app',
      fn: {
        kind: 'lam',
        body: {
          kind: 'app',
          fn: {
            kind: 'app',
            fn: { kind: 'prim', op: 'boolean-equals' },
            arg: { kind: 'var', name: 'x' },
          },
          arg: { kind: 'bool', value: false },
        },
      },
    },
  });
});

test('=== between a number and a boolean is rejected with the answer', () => {
  const result = javascriptToIr('1 === true');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct:
        '=== between a number and a boolean — always false; write false',
      span: { start: 0, end: 10 },
    },
  });
});

test('a call site types the === inside a shared function', () => {
  const equalsIn = (source: string): unknown => {
    const result = javascriptToIr(source);
    expect(result.ok).toBe(true);
    if (!result.ok) return null;
    return result.ir;
  };
  expect(equalsIn('const f = (a, b) => a === b; f(1, 2)')).toMatchObject({
    arg: {
      kind: 'lam',
      body: { kind: 'lam', body: { fn: { fn: { op: 'equals' } } } },
    },
  });
  expect(equalsIn('const f = (a, b) => a === b; f(true, false)')).toMatchObject(
    {
      arg: {
        kind: 'lam',
        body: { kind: 'lam', body: { fn: { fn: { op: 'boolean-equals' } } } },
      },
    },
  );
});

test('one function compared at two different types is rejected', () => {
  const result = javascriptToIr(
    'const f = (a, b) => a === b; f(1, 2) && f(true, false)',
  );
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'type mismatch: a number vs a boolean',
    },
  });
});

test('coercing arithmetic is rejected as a type mismatch', () => {
  const result = javascriptToIr('1 + true');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'type mismatch: a number vs a boolean',
    },
  });
});

test('a number as a ternary condition is rejected', () => {
  const result = javascriptToIr('(n => n ? 1 : 2)(5)');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'a condition must be a boolean — got a number',
    },
  });
});

test('a free identifier comes back as an unbound-identifier diagnostic', () => {
  const result = javascriptToIr('y');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unbound-identifier',
      name: 'y',
      span: { start: 0, end: 1 },
    },
  });
});

test('undefined has no binding and is reported as unbound', () => {
  const result = javascriptToIr('undefined');
  expect(result).toMatchObject({
    ok: false,
    error: { kind: 'unbound-identifier', name: 'undefined' },
  });
});

test('mutual recursion reports the forward reference as unbound', () => {
  const source = [
    'function even(n) { return n === 0 ? true : odd(n - 1) }',
    'function odd(n) { return n === 0 ? false : even(n - 1) }',
    'even(2)',
  ].join('\n');
  const result = javascriptToIr(source);
  expect(result).toMatchObject({
    ok: false,
    error: { kind: 'unbound-identifier', name: 'odd' },
  });
});

test('&& on numbers resolves to the truthiness prim', () => {
  const result = javascriptToIr('const x = 5; x && 3');
  expect(result).toMatchObject({
    ok: true,
    ir: {
      kind: 'app',
      fn: {
        kind: 'lam',
        body: {
          kind: 'app',
          fn: {
            kind: 'app',
            fn: { kind: 'prim', op: 'integer-and' },
            arg: { kind: 'var', name: 'x' },
          },
          arg: { kind: 'int', value: 3 },
        },
      },
      arg: { kind: 'int', value: 5 },
    },
  });
});

test('! dispatches on its operand type', () => {
  expect(javascriptToIr('!false')).toMatchObject({
    ok: true,
    ir: { fn: { kind: 'prim', op: 'not' } },
  });
  expect(javascriptToIr('(n => !n)(3)')).toMatchObject({
    ok: true,
    ir: {
      fn: { kind: 'lam', body: { fn: { kind: 'prim', op: 'integer-not' } } },
    },
  });
});

test('&& between a number and a boolean is rejected', () => {
  const result = javascriptToIr('5 && true');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct:
        '&& between a number and a boolean — one term cannot return both',
      span: { start: 0, end: 9 },
    },
  });
});
