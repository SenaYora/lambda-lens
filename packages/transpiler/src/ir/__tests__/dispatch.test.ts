import { expect, test } from 'vitest';

import { UnsupportedConstructError } from '../../diagnostics';
import { resolveOperators } from '../dispatch';
import {
  IrApp,
  IrBool,
  IrFix,
  IrIf,
  IrInt,
  IrLam,
  type IrNode,
  IrPrim,
  IrVar,
  type PrimOp,
} from '../ir';

const s = { start: 0, end: 0 };

function compare(op: PrimOp, left: IrNode, right: IrNode): IrNode {
  return IrApp(IrApp(IrPrim(op, s), left, s), right, s);
}

function expectRejected(node: IrNode, construct: string): void {
  let error: unknown;
  try {
    resolveOperators(node);
  } catch (thrown) {
    error = thrown;
  }
  if (!(error instanceof UnsupportedConstructError)) {
    throw new Error(`expected UnsupportedConstructError, got: ${error}`);
  }
  expect(error.construct).toBe(construct);
}

test('integer operands keep the integer equals', () => {
  const node = compare('equals', IrInt(1, s), IrInt(2, s));
  expect(resolveOperators(node)).toEqual(node);
});

test('boolean operands rewrite to the boolean equals', () => {
  expect(
    resolveOperators(compare('equals', IrBool(true, s), IrBool(false, s))),
  ).toEqual(compare('boolean-equals', IrBool(true, s), IrBool(false, s)));
  expect(
    resolveOperators(compare('not-equals', IrBool(true, s), IrBool(false, s))),
  ).toEqual(compare('boolean-not-equals', IrBool(true, s), IrBool(false, s)));
});

test('one known side is enough — the unknown side follows it', () => {
  const untypedParam = (body: IrNode): IrNode => IrLam('x', body, s);
  expect(
    resolveOperators(
      untypedParam(compare('equals', IrVar('x', s), IrInt(0, s))),
    ),
  ).toEqual(untypedParam(compare('equals', IrVar('x', s), IrInt(0, s))));
  expect(
    resolveOperators(
      untypedParam(compare('equals', IrVar('x', s), IrBool(true, s))),
    ),
  ).toEqual(
    untypedParam(compare('boolean-equals', IrVar('x', s), IrBool(true, s))),
  );
});

test('a binding types its variable from the initializer', () => {
  const bind = (init: IrNode, body: IrNode): IrNode =>
    IrApp(IrLam('x', body, s), init, s);
  expect(
    resolveOperators(
      bind(IrBool(true, s), compare('equals', IrVar('x', s), IrBool(false, s))),
    ),
  ).toEqual(
    bind(
      IrBool(true, s),
      compare('boolean-equals', IrVar('x', s), IrBool(false, s)),
    ),
  );
  expectRejected(
    bind(IrBool(true, s), compare('equals', IrVar('x', s), IrInt(1, s))),
    '=== between a number and a boolean — always false; write false',
  );
});

test('a lambda parameter shadows an outer binding back to unknown', () => {
  const node = IrApp(
    IrLam(
      'x',
      IrLam('x', compare('equals', IrVar('x', s), IrBool(true, s)), s),
      s,
    ),
    IrInt(1, s),
    s,
  );
  const resolved = IrApp(
    IrLam(
      'x',
      IrLam('x', compare('boolean-equals', IrVar('x', s), IrBool(true, s)), s),
      s,
    ),
    IrInt(1, s),
    s,
  );
  expect(resolveOperators(node)).toEqual(resolved);
});

test('prim applications type their result', () => {
  const sum = compare('add', IrVar('a', s), IrVar('b', s));
  const negated = IrApp(IrPrim('not', s), IrVar('a', s), s);
  expect(
    resolveOperators(IrLam('a', compare('equals', sum, IrVar('a', s)), s)),
  ).toEqual(IrLam('a', compare('equals', sum, IrVar('a', s)), s));
  expect(
    resolveOperators(IrLam('a', compare('equals', negated, IrVar('a', s)), s)),
  ).toEqual(IrLam('a', compare('boolean-equals', negated, IrVar('a', s)), s));
});

test('an if types itself when both branches agree', () => {
  const pick = IrIf(IrVar('c', s), IrInt(1, s), IrInt(2, s), s);
  const node = IrLam(
    'c',
    IrLam('x', compare('equals', pick, IrVar('x', s)), s),
    s,
  );
  expect(resolveOperators(node)).toEqual(node);
});

test('a nested comparison is a boolean operand for the outer one', () => {
  const inner = compare('equals', IrInt(1, s), IrInt(2, s));
  expect(resolveOperators(compare('equals', inner, IrBool(false, s)))).toEqual(
    compare('boolean-equals', inner, IrBool(false, s)),
  );
});

test('mixed number and boolean operands are rejected, naming the answer', () => {
  expectRejected(
    compare('equals', IrInt(1, s), IrBool(true, s)),
    '=== between a number and a boolean — always false; write false',
  );
  expectRejected(
    compare('not-equals', IrBool(true, s), IrInt(1, s)),
    '!== between a number and a boolean — always true; write true',
  );
});

test('function operands are rejected — no reference equality', () => {
  const identity = IrLam('x', IrVar('x', s), s);
  expectRejected(
    compare('equals', identity, identity),
    '=== on a function — reference equality has no encoding',
  );
  expectRejected(
    IrFix('f', IrLam('n', compare('equals', IrVar('f', s), IrInt(1, s)), s), s),
    '=== on a function — reference equality has no encoding',
  );
});

test('a call site types the comparison inside the called function', () => {
  const program = (left: IrNode, right: IrNode): IrNode =>
    IrApp(
      IrLam('f', IrApp(IrApp(IrVar('f', s), left, s), right, s), s),
      IrLam(
        'a',
        IrLam('b', compare('equals', IrVar('a', s), IrVar('b', s)), s),
        s,
      ),
      s,
    );
  const resolved = (op: PrimOp, left: IrNode, right: IrNode): IrNode =>
    IrApp(
      IrLam('f', IrApp(IrApp(IrVar('f', s), left, s), right, s), s),
      IrLam('a', IrLam('b', compare(op, IrVar('a', s), IrVar('b', s)), s), s),
      s,
    );
  expect(resolveOperators(program(IrInt(1, s), IrInt(2, s)))).toEqual(
    resolved('equals', IrInt(1, s), IrInt(2, s)),
  );
  expect(resolveOperators(program(IrBool(true, s), IrBool(false, s)))).toEqual(
    resolved('boolean-equals', IrBool(true, s), IrBool(false, s)),
  );
});

test('one function compared at two different types is rejected', () => {
  const call = (left: IrNode, right: IrNode): IrNode =>
    IrApp(IrApp(IrVar('f', s), left, s), right, s);
  const node = IrApp(
    IrLam(
      'f',
      compare(
        'and',
        call(IrInt(1, s), IrInt(2, s)),
        call(IrBool(true, s), IrBool(false, s)),
      ),
      s,
    ),
    IrLam(
      'a',
      IrLam('b', compare('equals', IrVar('a', s), IrVar('b', s)), s),
      s,
    ),
    s,
  );
  expectRejected(node, 'type mismatch: a number vs a boolean');
});

test('self-application is not rejected — no occurs check', () => {
  const selfApply = IrLam('x', IrApp(IrVar('x', s), IrVar('x', s), s), s);
  const omega = IrApp(selfApply, selfApply, s);
  expect(resolveOperators(omega)).toEqual(omega);
});

test('two untypeable operands are rejected rather than guessed', () => {
  const node = IrLam(
    'a',
    IrLam('b', compare('equals', IrVar('a', s), IrVar('b', s)), s),
    s,
  );
  expectRejected(node, '=== between operands of unknown type');
});

function not(operand: IrNode): IrNode {
  return IrApp(IrPrim('not', s), operand, s);
}

test('logical operators on booleans keep the boolean terms', () => {
  const conjunction = compare('and', IrBool(true, s), IrBool(false, s));
  const disjunction = compare('or', IrBool(true, s), IrBool(false, s));
  const negation = not(IrBool(true, s));
  expect(resolveOperators(conjunction)).toEqual(conjunction);
  expect(resolveOperators(disjunction)).toEqual(disjunction);
  expect(resolveOperators(negation)).toEqual(negation);
});

test('logical operators on integers rewrite to the truthiness terms', () => {
  expect(resolveOperators(compare('and', IrInt(5, s), IrInt(3, s)))).toEqual(
    compare('integer-and', IrInt(5, s), IrInt(3, s)),
  );
  expect(resolveOperators(compare('or', IrInt(0, s), IrInt(3, s)))).toEqual(
    compare('integer-or', IrInt(0, s), IrInt(3, s)),
  );
  expect(resolveOperators(not(IrInt(0, s)))).toEqual(
    IrApp(IrPrim('integer-not', s), IrInt(0, s), s),
  );
});

test('one known operand types the other side of a logical operator', () => {
  const node = IrLam('x', compare('and', IrVar('x', s), IrInt(1, s)), s);
  expect(resolveOperators(node)).toEqual(
    IrLam('x', compare('integer-and', IrVar('x', s), IrInt(1, s)), s),
  );
});

test('&& answers its operand type — a nested && is an integer operand', () => {
  const inner = compare('and', IrInt(5, s), IrInt(3, s));
  expect(resolveOperators(compare('equals', inner, IrInt(3, s)))).toEqual(
    compare(
      'equals',
      compare('integer-and', IrInt(5, s), IrInt(3, s)),
      IrInt(3, s),
    ),
  );
});

test('! answers a boolean whatever it negates', () => {
  const node = compare('equals', not(IrInt(1, s)), IrBool(false, s));
  expect(resolveOperators(node)).toEqual(
    compare(
      'boolean-equals',
      IrApp(IrPrim('integer-not', s), IrInt(1, s), s),
      IrBool(false, s),
    ),
  );
});

test('mixed logical operands are rejected — no single result type', () => {
  expectRejected(
    compare('and', IrInt(1, s), IrBool(true, s)),
    '&& between a number and a boolean — one term cannot return both',
  );
  expectRejected(
    compare('or', IrBool(true, s), IrInt(1, s)),
    '|| between a boolean and a number — one term cannot return both',
  );
});

test('logical operators on functions are rejected — constantly truthy', () => {
  const identity = IrLam('x', IrVar('x', s), s);
  expectRejected(
    compare('and', identity, identity),
    '&& on a function — a function is always truthy; write the right operand',
  );
  expectRejected(
    compare('or', identity, identity),
    '|| on a function — a function is always truthy; write the left operand',
  );
  expectRejected(
    not(identity),
    '! on a function — a function is always truthy; write false',
  );
});

test('untypeable logical operands are rejected rather than guessed', () => {
  expectRejected(
    IrLam('a', IrLam('b', compare('and', IrVar('a', s), IrVar('b', s)), s), s),
    '&& between operands of unknown type',
  );
  expectRejected(
    IrLam('a', not(IrVar('a', s)), s),
    '! on an operand of unknown type',
  );
});
