import { expect, test } from 'vitest';

import {
  alphaEquivalent,
  App,
  churchEncoding,
  Lam,
  reduce,
  type Term,
  termAt,
  THETA,
  Var,
  WHILE,
  Y,
} from '@lambda-lens/core';

import {
  IrApp,
  IrBool,
  IrFix,
  IrGet,
  IrIf,
  IrInt,
  IrInvoke,
  IrLam,
  type IrNode,
  IrObject,
  IrPrim,
  IrVar,
  IrWhile,
  type PrimOp,
} from '../../ir';
import { spanAt } from '../../provenance';
import { encode } from '../encode';

const s = { start: 0, end: 0 };
const { booleans, integers, naturals, objects } = churchEncoding;

const normalForm = (term: Term, maxSteps = 500_000): Term => {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  return trace.result;
};

const binary = (op: PrimOp, left: IrNode, right: IrNode) =>
  IrApp(IrApp(IrPrim(op, s), left, s), right, s);

test('variables, lambdas and applications encode positionally', () => {
  const ir = IrLam(
    'x',
    IrLam('y', IrApp(IrVar('x', s), IrVar('y', s), s), s),
    s,
  );
  const { term } = encode(ir);
  expect(alphaEquivalent(term, Lam('x', 'y', App(Var(1), Var(0))))).toBe(true);
});

test('shadowing resolves to the innermost binder', () => {
  const ir = IrLam('x', IrLam('x', IrVar('x', s), s), s);
  const { term } = encode(ir);
  expect(alphaEquivalent(term, Lam('x', 'x', Var(0)))).toBe(true);
});

test('an unbound variable throws', () => {
  expect(() => encode(IrVar('ghost', s))).toThrow('unbound variable ghost');
});

test('IrGet throws — resolveOperators must run first', () => {
  const ir = IrGet(IrObject([], s), 'x', s);
  expect(() => encode(ir)).toThrow('IrGet reached the encoder');
});

test('literals encode to their church values', () => {
  expect(
    alphaEquivalent(encode(IrInt(3, s)).term, integers.fromInteger(3)),
  ).toBe(true);
  expect(
    alphaEquivalent(encode(IrInt(-2, s)).term, integers.fromInteger(-2)),
  ).toBe(true);
  expect(alphaEquivalent(encode(IrBool(true, s)).term, booleans.TRUE)).toBe(
    true,
  );
  expect(alphaEquivalent(encode(IrBool(false, s)).term, booleans.FALSE)).toBe(
    true,
  );
});

test('a natural literal encodes to its bare church numeral', () => {
  const { term, notation } = encode(IrInt(3, s, true));
  expect(alphaEquivalent(term, naturals.fromNatural(3))).toBe(true);
  expect(notation).toEqual([
    { path: [], glyph: { kind: 'natural', label: '3' } },
  ]);
});

test('natural prims encode to the natural operators', () => {
  const { term, notation } = encode(
    IrApp(
      IrApp(IrPrim('add', s, true), IrInt(1, s, true), s),
      IrInt(2, s, true),
      s,
    ),
  );
  const expected = App(
    naturals.ADD,
    naturals.fromNatural(1),
    naturals.fromNatural(2),
  );
  expect(alphaEquivalent(term, expected)).toBe(true);
  expect(naturals.readNatural(normalForm(term))).toBe(3);
  expect(notation[0]).toEqual({
    path: ['fn', 'fn'],
    glyph: { kind: 'operator', label: '+' },
    result: 'natural',
  });
});

test('natural truthiness prims use the natural IS_ZERO', () => {
  const conjunction = encode(
    IrApp(
      IrApp(IrPrim('integer-and', s, true), IrInt(5, s, true), s),
      IrInt(3, s, true),
      s,
    ),
  ).term;
  expect(naturals.readNatural(normalForm(conjunction))).toBe(3);
  const not = encode(
    IrApp(IrPrim('integer-not', s, true), IrInt(0, s, true), s),
  ).term;
  expect(booleans.readBoolean(normalForm(not))).toBe(true);
});

test('addition keeps its structure and reduces to its value', () => {
  const { term } = encode(binary('add', IrInt(1, s), IrInt(2, s)));
  const expected = App(
    integers.ADD,
    integers.fromInteger(1),
    integers.fromInteger(2),
  );
  expect(alphaEquivalent(term, expected)).toBe(true);
  expect(integers.readInteger(normalForm(term))).toBe(3);
});

test('subtraction below zero reads back without normalizing', () => {
  const { term } = encode(binary('subtract', IrInt(1, s), IrInt(2, s)));
  expect(integers.readInteger(normalForm(term))).toBe(-1);
});

test('comparisons and boolean prims reduce to booleans', () => {
  const lesser = encode(binary('lesser', IrInt(2, s), IrInt(3, s))).term;
  expect(booleans.readBoolean(normalForm(lesser))).toBe(true);
  const equals = encode(
    binary('boolean-equals', IrBool(true, s), IrBool(false, s)),
  ).term;
  expect(booleans.readBoolean(normalForm(equals))).toBe(false);
});

test('integer truthiness prims answer one of their operands', () => {
  const evaluate = (op: 'integer-and' | 'integer-or', a: number, b: number) => {
    const { term } = encode(binary(op, IrInt(a, s), IrInt(b, s)));
    return integers.readInteger(normalForm(term));
  };
  expect(evaluate('integer-and', 5, 3)).toBe(3);
  expect(evaluate('integer-and', 0, 3)).toBe(0);
  expect(evaluate('integer-or', 5, 3)).toBe(5);
  expect(evaluate('integer-or', 0, 3)).toBe(3);
  const not = encode(IrApp(IrPrim('integer-not', s), IrInt(0, s), s)).term;
  expect(booleans.readBoolean(normalForm(not))).toBe(true);
});

test('if selects a branch without thunking', () => {
  const omega = IrApp(
    IrLam('x', IrApp(IrVar('x', s), IrVar('x', s), s), s),
    IrLam('x', IrApp(IrVar('x', s), IrVar('x', s), s), s),
    s,
  );
  const { term } = encode(IrIf(IrBool(true, s), IrInt(1, s), omega, s));
  expect(integers.readInteger(normalForm(term))).toBe(1);
});

const factorialProgram = IrApp(
  IrFix(
    'fact',
    IrLam(
      'n',
      IrIf(
        binary('equals', IrVar('n', s), IrInt(0, s)),
        IrInt(1, s),
        binary(
          'multiply',
          IrVar('n', s),
          IrApp(
            IrVar('fact', s),
            binary('subtract', IrVar('n', s), IrInt(1, s)),
            s,
          ),
        ),
        s,
      ),
      s,
    ),
    s,
  ),
  IrInt(3, s),
  s,
);

test('fix uses Y by default and recursion computes', () => {
  const { term } = encode(factorialProgram);
  const fix = termAt(term, ['fn']);
  expect(fix && termAt(fix, ['fn'])).toBeTruthy();
  expect(alphaEquivalent(termAt(term, ['fn', 'fn'])!, Y)).toBe(true);
  expect(integers.readInteger(normalForm(term, 2_000_000))).toBe(6);
});

test('the fixedPoint option replaces Y', () => {
  const ir = IrFix('f', IrLam('x', IrVar('x', s), s), s);
  const { term } = encode(ir, { fixedPoint: THETA });
  expect(alphaEquivalent(termAt(term, ['fn'])!, THETA)).toBe(true);
});

const objectProgram = (body: (object: IrNode) => IrNode) =>
  body(
    IrObject(
      [
        {
          name: 'm',
          method: true,
          value: IrLam(
            'this',
            IrLam(
              'k',
              binary(
                'multiply',
                IrInvoke(IrVar('this', s), 'n', 1, 2, s),
                IrVar('k', s),
              ),
              s,
            ),
            s,
          ),
          span: s,
        },
        { name: 'n', method: false, value: IrInt(2, s), span: s },
      ],
      s,
    ),
  );

test('an object literal encodes to the selector tuple of its slots', () => {
  const ir = IrObject(
    [
      { name: 'x', method: false, value: IrInt(1, s), span: s },
      { name: 'y', method: false, value: IrInt(2, s), span: s },
    ],
    s,
  );
  const { term } = encode(ir);
  const expected = objects.fromMethods([
    objects.field(integers.fromInteger(1)),
    objects.field(integers.fromInteger(2)),
  ]);
  expect(alphaEquivalent(term, expected)).toBe(true);
});

test('invoking a field slot reads the field back', () => {
  const ir = objectProgram(object => IrInvoke(object, 'n', 1, 2, s));
  const { term } = encode(ir);
  expect(integers.readInteger(normalForm(term))).toBe(2);
});

test('a method sees this through self-application', () => {
  const ir = objectProgram(object =>
    IrApp(IrInvoke(object, 'm', 0, 2, s), IrInt(3, s), s),
  );
  const { term } = encode(ir);
  expect(integers.readInteger(normalForm(term))).toBe(6);
});

test('provenance records each IR node at its path', () => {
  const spans = [
    { start: 0, end: 5 },
    { start: 0, end: 3 },
    { start: 0, end: 1 },
    { start: 2, end: 3 },
    { start: 4, end: 5 },
  ] as const;
  const ir = IrApp(
    IrApp(IrPrim('add', spans[2]), IrInt(1, spans[3]), spans[1]),
    IrInt(2, spans[4]),
    spans[0],
  );
  const { provenance } = encode(ir);
  expect(provenance.get('')).toEqual(spans[0]);
  expect(provenance.get('fn')).toEqual(spans[1]);
  expect(provenance.get('fn.fn')).toEqual(spans[2]);
  expect(provenance.get('fn.arg')).toEqual(spans[3]);
  expect(provenance.get('arg')).toEqual(spans[4]);
});

test('spanAt falls back to the nearest enclosing span', () => {
  const primSpan = { start: 0, end: 1 };
  const ir = IrApp(
    IrApp(IrPrim('add', primSpan), IrInt(1, s), s),
    IrInt(2, s),
    { start: 0, end: 5 },
  );
  const { provenance } = encode(ir);
  expect(spanAt(provenance, ['fn', 'fn', 'body'])).toEqual(primSpan);
  expect(spanAt(provenance, [])).toEqual({ start: 0, end: 5 });
});

test('every provenance key addresses a real subterm', () => {
  const programs = [
    factorialProgram,
    objectProgram(object =>
      IrApp(IrInvoke(object, 'm', 0, 2, s), IrInt(3, s), s),
    ),
  ];
  for (const program of programs) {
    const { term, provenance } = encode(program);
    for (const key of provenance.keys()) {
      const path = key === '' ? [] : key.split('.');
      expect(termAt(term, path as ('fn' | 'arg' | 'body')[])).not.toBeNull();
    }
  }
});

test('IrWhile encodes as WHILE condition body state', () => {
  const ir = IrWhile(
    IrLam('n', IrApp(IrPrim('integer-not', s), IrVar('n', s), s), s),
    IrLam('n', binary('subtract', IrVar('n', s), IrInt(1, s)), s),
    IrInt(2, s),
    s,
  );
  const { term, provenance } = encode(ir);
  expect(alphaEquivalent(termAt(term, ['fn', 'fn', 'fn'])!, WHILE)).toBe(true);
  expect(alphaEquivalent(termAt(term, ['arg'])!, integers.fromInteger(2))).toBe(
    true,
  );
  expect(spanAt(provenance, ['fn', 'fn', 'arg'])).toEqual(s);
  expect(spanAt(provenance, ['fn', 'arg'])).toEqual(s);
});
