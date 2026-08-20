import { expect, test } from 'vitest';

import { churchEncoding, reduce } from '@lambda-lens/core';

import { javascriptToIr, javascriptToTerm } from '../javascript';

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

test('an object literal and field access transpile to a slot invoke', () => {
  const result = javascriptToIr('const p = { y: 3, x: 2 }; p.x');
  expect(result).toMatchObject({
    ok: true,
    ir: {
      kind: 'app',
      fn: {
        kind: 'lam',
        param: 'p',
        body: {
          kind: 'invoke',
          name: 'x',
          index: 0,
          width: 2,
          object: { kind: 'var', name: 'p' },
        },
      },
      // Canonical slot order: sorted names, not source order.
      arg: { kind: 'object', properties: [{ name: 'x' }, { name: 'y' }] },
    },
  });
});

test('a method call binds this to its object', () => {
  const result = javascriptToIr(
    'const c = { count: 2, next(u) { return this.count + u } }; c.next(1)',
  );
  expect(result).toMatchObject({
    ok: true,
    ir: {
      fn: {
        kind: 'lam',
        param: 'c',
        body: {
          kind: 'app',
          fn: { kind: 'invoke', name: 'next', index: 1, width: 2 },
          arg: { kind: 'int', value: 1 },
        },
      },
      arg: {
        kind: 'object',
        properties: [
          { name: 'count', method: false },
          {
            name: 'next',
            method: true,
            value: {
              kind: 'lam',
              param: 'this',
              body: {
                kind: 'lam',
                param: 'u',
                body: {
                  fn: {
                    fn: { kind: 'prim', op: 'add' },
                    arg: {
                      kind: 'invoke',
                      name: 'count',
                      index: 0,
                      width: 2,
                      object: { kind: 'var', name: 'this' },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  });
});

test('a call site shapes the object parameter of a shared function', () => {
  const result = javascriptToIr(
    'const getX = (o) => o.x; getX({ x: 5, y: 1 })',
  );
  expect(result).toMatchObject({
    ok: true,
    ir: {
      fn: {
        kind: 'lam',
        param: 'getX',
        body: {
          kind: 'app',
          arg: { kind: 'object' },
        },
      },
      arg: {
        kind: 'lam',
        param: 'o',
        body: { kind: 'invoke', name: 'x', index: 0, width: 2 },
      },
    },
  });
});

test('a missing property is rejected, naming the shape', () => {
  const result = javascriptToIr('const p = { x: 1 }; p.y');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: '.y does not exist on an object { x }',
    },
  });
});

test('access on an object no literal ever shapes is rejected', () => {
  const result = javascriptToIr('(o) => o.x');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: '.x on an object of unknown shape',
    },
  });
});

test('this outside a method is rejected', () => {
  expect(javascriptToIr('this')).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'this outside a method',
    },
  });
  // An arrow does not bind this — JS's lexical rule, kept honestly.
  expect(javascriptToIr('({ a: 1, f: (x) => this.a })')).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'this outside a method',
    },
  });
});

test('a program transpiles to a term and reduces to its value', () => {
  const result = javascriptToTerm('const x = 2; x + 1');
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const trace = reduce(result.term, { maxSteps: 100_000 });
  expect(trace.outcome).toBe('normal-form');
  expect(churchEncoding.integers.readInteger(trace.result)).toBe(3);
  expect(result.provenance.get('')).toBeDefined();
});

test('a diagnostic passes through javascriptToTerm unchanged', () => {
  const result = javascriptToTerm('1.5');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'non-integer literal 1.5',
    },
  });
});

test('object equality is rejected — reference equality has no encoding', () => {
  const result = javascriptToIr('({ x: 1 }) === { x: 1 }');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: '=== on an object — reference equality has no encoding',
    },
  });
});

test('a while over one variable reduces to its final value', () => {
  const result = javascriptToTerm('let i = 0; while (i < 3) { i = i + 1 } i');
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const trace = reduce(result.term, { maxSteps: 500_000 });
  expect(trace.outcome).toBe('normal-form');
  expect(churchEncoding.integers.readInteger(trace.result)).toBe(3);
});

test('a while over two variables computes 2 + 3 by countdown', () => {
  const result = javascriptToTerm(
    'let a = 2; let b = 3; while (b !== 0) { a = a + 1; b = b - 1 } a',
  );
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const trace = reduce(result.term, { maxSteps: 500_000 });
  expect(trace.outcome).toBe('normal-form');
  expect(churchEncoding.integers.readInteger(trace.result)).toBe(5);
});

test('a while condition that never turns false exhausts the budget', () => {
  const result = javascriptToTerm('let i = 0; while (0 < 1) { i = i + 1 } i');
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const trace = reduce(result.term, { maxSteps: 2000 });
  expect(trace.outcome).toBe('budget-exhausted');
});

test('a while condition that is a number is rejected', () => {
  const result = javascriptToIr('let x = 1; while (x) { x = x - 1 } x');
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: 'unsupported-construct',
      construct: 'a condition must be a boolean — got a number',
    },
  });
});

test('a while body that changes a variable to another type is rejected', () => {
  const result = javascriptToIr('let x = 1; while (x < 3) { x = true } x');
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.error.kind).toBe('unsupported-construct');
});

// The construct the "assign a ternary instead" diagnostic points at,
// exercised end to end: a branching loop body written as one assignment.
// n stays tiny on purpose: each iteration re-derives the unreduced state
// chain under normal order, so division-heavy loops grow steeply — n = 4
// is ~7k steps where n = 6 is out of reach for a unit test.
test('collatz of 4 counts its 2 steps with a ternary assignment', () => {
  const result = javascriptToTerm(
    'let n = 4; let steps = 0; while (n !== 1) { n = n % 2 === 0 ? n / 2 : 3 * n + 1; steps = steps + 1 } steps',
  );
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const trace = reduce(result.term, { maxSteps: 100_000 });
  expect(trace.outcome).toBe('normal-form');
  expect(churchEncoding.integers.readInteger(trace.result)).toBe(2);
});
