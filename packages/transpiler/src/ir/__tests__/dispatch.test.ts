import { expect, test } from 'vitest';

import { UnsupportedConstructError } from '../../diagnostics';
import { resolveOperators } from '../dispatch';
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
  type IrProperty,
  IrVar,
  type PrimOp,
} from '../ir';

const s = { start: 0, end: 0 };

const resolveIr = (node: IrNode): IrNode => resolveOperators(node).ir;

function compare(
  op: PrimOp,
  left: IrNode,
  right: IrNode,
  natural = false,
): IrNode {
  return IrApp(IrApp(IrPrim(op, s, natural), left, s), right, s);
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

test('number operands keep the numeric equals, narrowed to naturals', () => {
  const node = compare('equals', IrInt(1, s), IrInt(2, s));
  expect(resolveIr(node)).toEqual(
    compare('equals', IrInt(1, s, true), IrInt(2, s, true), true),
  );
});

test('boolean operands rewrite to the boolean equals', () => {
  expect(
    resolveIr(compare('equals', IrBool(true, s), IrBool(false, s))),
  ).toEqual(compare('boolean-equals', IrBool(true, s), IrBool(false, s)));
  expect(
    resolveIr(compare('not-equals', IrBool(true, s), IrBool(false, s))),
  ).toEqual(compare('boolean-not-equals', IrBool(true, s), IrBool(false, s)));
});

test('one known side is enough — the unknown side follows it', () => {
  const untypedParam = (body: IrNode): IrNode => IrLam('x', body, s);
  expect(
    resolveIr(untypedParam(compare('equals', IrVar('x', s), IrInt(0, s)))),
  ).toEqual(
    untypedParam(compare('equals', IrVar('x', s), IrInt(0, s, true), true)),
  );
  expect(
    resolveIr(untypedParam(compare('equals', IrVar('x', s), IrBool(true, s)))),
  ).toEqual(
    untypedParam(compare('boolean-equals', IrVar('x', s), IrBool(true, s))),
  );
});

test('a binding types its variable from the initializer', () => {
  const bind = (init: IrNode, body: IrNode): IrNode =>
    IrApp(IrLam('x', body, s), init, s);
  expect(
    resolveIr(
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
    '=== between a boolean and a number — always false; write false',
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
    IrInt(1, s, true),
    s,
  );
  expect(resolveIr(node)).toEqual(resolved);
});

test('prim applications type their result', () => {
  const sum = compare('add', IrVar('a', s), IrVar('b', s));
  const negated = IrApp(IrPrim('not', s), IrVar('a', s), s);
  expect(
    resolveIr(IrLam('a', compare('equals', sum, IrVar('a', s)), s)),
  ).toEqual(
    IrLam(
      'a',
      compare(
        'equals',
        compare('add', IrVar('a', s), IrVar('b', s), true),
        IrVar('a', s),
        true,
      ),
      s,
    ),
  );
  expect(
    resolveIr(IrLam('a', compare('equals', negated, IrVar('a', s)), s)),
  ).toEqual(IrLam('a', compare('boolean-equals', negated, IrVar('a', s)), s));
});

test('an if types itself when both branches agree', () => {
  const pick = IrIf(IrVar('c', s), IrInt(1, s), IrInt(2, s), s);
  const node = IrLam(
    'c',
    IrLam('x', compare('equals', pick, IrVar('x', s)), s),
    s,
  );
  expect(resolveIr(node)).toEqual(
    IrLam(
      'c',
      IrLam(
        'x',
        compare(
          'equals',
          IrIf(IrVar('c', s), IrInt(1, s, true), IrInt(2, s, true), s),
          IrVar('x', s),
          true,
        ),
        s,
      ),
      s,
    ),
  );
});

test('a nested comparison is a boolean operand for the outer one', () => {
  const inner = compare('equals', IrInt(1, s), IrInt(2, s));
  expect(resolveIr(compare('equals', inner, IrBool(false, s)))).toEqual(
    compare(
      'boolean-equals',
      compare('equals', IrInt(1, s, true), IrInt(2, s, true), true),
      IrBool(false, s),
    ),
  );
});

test('mixed number and boolean operands are rejected, naming the answer', () => {
  expectRejected(
    compare('equals', IrInt(1, s), IrBool(true, s)),
    '=== between a number and a boolean — always false; write false',
  );
  expectRejected(
    compare('not-equals', IrBool(true, s), IrInt(1, s)),
    '!== between a boolean and a number — always true; write true',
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
  const resolved = (
    op: PrimOp,
    left: IrNode,
    right: IrNode,
    natural = false,
  ): IrNode =>
    IrApp(
      IrLam('f', IrApp(IrApp(IrVar('f', s), left, s), right, s), s),
      IrLam(
        'a',
        IrLam('b', compare(op, IrVar('a', s), IrVar('b', s), natural), s),
        s,
      ),
      s,
    );
  expect(resolveIr(program(IrInt(1, s), IrInt(2, s)))).toEqual(
    resolved('equals', IrInt(1, s, true), IrInt(2, s, true), true),
  );
  expect(resolveIr(program(IrBool(true, s), IrBool(false, s)))).toEqual(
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
  expect(resolveIr(omega)).toEqual(omega);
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
  expect(resolveIr(conjunction)).toEqual(conjunction);
  expect(resolveIr(disjunction)).toEqual(disjunction);
  expect(resolveIr(negation)).toEqual(negation);
});

test('logical operators on numbers rewrite to the truthiness terms', () => {
  expect(resolveIr(compare('and', IrInt(5, s), IrInt(3, s)))).toEqual(
    compare('integer-and', IrInt(5, s, true), IrInt(3, s, true), true),
  );
  expect(resolveIr(compare('or', IrInt(0, s), IrInt(3, s)))).toEqual(
    compare('integer-or', IrInt(0, s, true), IrInt(3, s, true), true),
  );
  expect(resolveIr(not(IrInt(0, s)))).toEqual(
    IrApp(IrPrim('integer-not', s, true), IrInt(0, s, true), s),
  );
});

test('one known operand types the other side of a logical operator', () => {
  const node = IrLam('x', compare('and', IrVar('x', s), IrInt(1, s)), s);
  expect(resolveIr(node)).toEqual(
    IrLam(
      'x',
      compare('integer-and', IrVar('x', s), IrInt(1, s, true), true),
      s,
    ),
  );
});

test('&& answers its operand type — a nested && is a number operand', () => {
  const inner = compare('and', IrInt(5, s), IrInt(3, s));
  expect(resolveIr(compare('equals', inner, IrInt(3, s)))).toEqual(
    compare(
      'equals',
      compare('integer-and', IrInt(5, s, true), IrInt(3, s, true), true),
      IrInt(3, s, true),
      true,
    ),
  );
});

test('! answers a boolean whatever it negates', () => {
  const node = compare('equals', not(IrInt(1, s)), IrBool(false, s));
  expect(resolveIr(node)).toEqual(
    compare(
      'boolean-equals',
      IrApp(IrPrim('integer-not', s, true), IrInt(1, s, true), s),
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

function fieldOf(name: string, value: IrNode): IrProperty {
  return { name, value, method: false, span: s };
}

function methodOf(name: string, value: IrNode): IrProperty {
  return { name, value, method: true, span: s };
}

// Written y-first: resolution must re-order to the canonical sorted slots.
const pointIr = (): IrNode =>
  IrObject([fieldOf('y', IrInt(3, s)), fieldOf('x', IrInt(2, s))], s);

test('a property access resolves to an invoke on the sorted slot', () => {
  expect(resolveIr(IrGet(pointIr(), 'x', s))).toEqual(
    IrInvoke(
      IrObject(
        [fieldOf('x', IrInt(2, s, true)), fieldOf('y', IrInt(3, s, true))],
        s,
      ),
      'x',
      0,
      2,
      s,
    ),
  );
});

test('this inside a method is typed as the object itself', () => {
  const method = IrLam(
    'this',
    IrLam(
      'a',
      IrApp(
        IrApp(IrPrim('add', s), IrGet(IrVar('this', s), 'x', s), s),
        IrVar('a', s),
        s,
      ),
      s,
    ),
    s,
  );
  const node = IrApp(
    IrGet(
      IrObject([fieldOf('x', IrInt(2, s)), methodOf('m', method)], s),
      'm',
      s,
    ),
    IrInt(1, s),
    s,
  );
  const resolvedMethod = IrLam(
    'this',
    IrLam(
      'a',
      IrApp(
        IrApp(
          IrPrim('add', s, true),
          IrInvoke(IrVar('this', s), 'x', 1, 2, s),
          s,
        ),
        IrVar('a', s),
        s,
      ),
      s,
    ),
    s,
  );
  expect(resolveIr(node)).toEqual(
    IrApp(
      IrInvoke(
        IrObject(
          [methodOf('m', resolvedMethod), fieldOf('x', IrInt(2, s, true))],
          s,
        ),
        'm',
        0,
        2,
        s,
      ),
      IrInt(1, s, true),
      s,
    ),
  );
});

test('a call site shapes the object parameter it accesses', () => {
  const node = IrApp(IrLam('o', IrGet(IrVar('o', s), 'x', s), s), pointIr(), s);
  expect(resolveIr(node)).toEqual(
    IrApp(
      IrLam('o', IrInvoke(IrVar('o', s), 'x', 0, 2, s), s),
      IrObject(
        [fieldOf('x', IrInt(2, s, true)), fieldOf('y', IrInt(3, s, true))],
        s,
      ),
      s,
    ),
  );
});

test('property access on a non-object is rejected', () => {
  expectRejected(IrGet(IrInt(1, s), 'x', s), '.x on a number');
});

test('a property the shape lacks is rejected, naming the shape', () => {
  expectRejected(
    IrGet(pointIr(), 'z', s),
    '.z does not exist on an object { x, y }',
  );
});

test('access on an object no literal ever shapes is rejected', () => {
  expectRejected(
    IrLam('o', IrGet(IrVar('o', s), 'x', s), s),
    '.x on an object of unknown shape',
  );
});

test('one function used at two different shapes is rejected', () => {
  const call = (argument: IrNode): IrNode => IrApp(IrVar('f', s), argument, s);
  const node = IrApp(
    IrLam(
      'f',
      IrApp(
        IrApp(
          IrPrim('add', s),
          call(IrObject([fieldOf('x', IrInt(1, s))], s)),
          s,
        ),
        call(pointIr()),
        s,
      ),
      s,
    ),
    IrLam('o', IrGet(IrVar('o', s), 'x', s), s),
    s,
  );
  expectRejected(node, 'type mismatch: an object { x } vs an object { x, y }');
});

test('equality and truthiness on objects are rejected', () => {
  expectRejected(
    compare('equals', pointIr(), pointIr()),
    '=== on an object — reference equality has no encoding',
  );
  expectRejected(
    compare('equals', pointIr(), IrInt(1, s)),
    '=== on an object — reference equality has no encoding',
  );
  expectRejected(
    compare('and', pointIr(), pointIr()),
    '&& on an object — an object is always truthy; write the right operand',
  );
  expectRejected(
    not(pointIr()),
    '! on an object — an object is always truthy; write false',
  );
});

test('an object as a condition is rejected', () => {
  expectRejected(
    IrIf(pointIr(), IrInt(1, s), IrInt(2, s), s),
    'a condition must be a boolean — got an object { x, y }',
  );
});

test('subtraction keeps its numbers integer', () => {
  const node = compare('subtract', IrInt(2, s), IrInt(3, s));
  expect(resolveIr(node)).toEqual(node);
});

test('negation keeps its number integer', () => {
  const node = IrApp(IrPrim('negate', s), IrInt(2, s), s);
  expect(resolveIr(node)).toEqual(node);
});

test('a negative literal keeps the numbers it meets integer', () => {
  const node = compare('add', IrInt(-2, s), IrInt(3, s));
  expect(resolveIr(node)).toEqual(node);
});

test('a subtraction operand widens the function it flows into', () => {
  const node = IrApp(
    IrLam('x', compare('add', IrVar('x', s), IrInt(1, s)), s),
    compare('subtract', IrInt(5, s), IrInt(3, s)),
    s,
  );
  expect(resolveIr(node)).toEqual(node);
});

test('resolveOperators reports the program result kind', () => {
  expect(
    resolveOperators(compare('add', IrInt(2, s), IrInt(3, s))).result,
  ).toBe('natural');
  expect(
    resolveOperators(compare('subtract', IrInt(2, s), IrInt(3, s))).result,
  ).toBe('integer');
  expect(
    resolveOperators(compare('lesser', IrInt(2, s), IrInt(3, s))).result,
  ).toBe('boolean');
  expect(resolveOperators(IrLam('x', IrVar('x', s), s)).result).toBe(null);
});

test('narrow: false keeps every number integer', () => {
  const node = compare('add', IrInt(2, s), IrInt(3, s));
  expect(resolveOperators(node, { narrow: false }).ir).toEqual(node);
  expect(resolveOperators(node, { narrow: false }).result).toBe('integer');
});

test('narrow: false dispatches truthiness and equality wide', () => {
  const equals = compare('equals', IrInt(1, s), IrInt(2, s));
  expect(resolveOperators(equals, { narrow: false }).ir).toEqual(equals);
  const not = IrApp(IrPrim('not', s), IrInt(1, s), s);
  expect(resolveOperators(not, { narrow: false }).ir).toEqual(
    IrApp(IrPrim('integer-not', s), IrInt(1, s), s),
  );
});

test('narrow: false leaves booleans alone', () => {
  const node = compare('equals', IrBool(true, s), IrBool(false, s));
  expect(resolveOperators(node, { narrow: false }).ir).toEqual(
    compare('boolean-equals', IrBool(true, s), IrBool(false, s)),
  );
  expect(resolveOperators(node, { narrow: false }).result).toBe('boolean');
});
