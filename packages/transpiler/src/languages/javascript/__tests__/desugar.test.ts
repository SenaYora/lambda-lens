import { expect, test } from 'vitest';

import { UnsupportedConstructError } from '../../../diagnostics';
import {
  IrApp,
  IrBool,
  IrFix,
  IrGet,
  IrIf,
  IrInt,
  IrLam,
  type IrNode,
  IrObject,
  IrPrim,
  type IrProperty,
  IrVar,
  IrWhile,
  type PrimOp,
} from '../../../ir';
import { desugarProgram } from '../desugar';
import { parseJavaScript } from '../parse';

const s = { start: 0, end: 0 };

function desugar(source: string): IrNode {
  const parsed = parseJavaScript(source);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return desugarProgram(parsed.program);
}

function withoutSpans(node: IrNode): unknown {
  switch (node.kind) {
    case 'var':
      return { kind: node.kind, name: node.name };
    case 'lam':
      return {
        kind: node.kind,
        param: node.param,
        body: withoutSpans(node.body),
      };
    case 'app':
      return {
        kind: node.kind,
        fn: withoutSpans(node.fn),
        arg: withoutSpans(node.arg),
      };
    case 'bool':
    case 'int':
      return { kind: node.kind, value: node.value };
    case 'prim':
      return { kind: node.kind, op: node.op };
    case 'if':
      return {
        kind: node.kind,
        condition: withoutSpans(node.condition),
        consequent: withoutSpans(node.consequent),
        alternative: withoutSpans(node.alternative),
      };
    case 'fix':
      return {
        kind: node.kind,
        name: node.name,
        body: withoutSpans(node.body),
      };
    case 'object':
      return {
        kind: node.kind,
        properties: node.properties.map(property => ({
          name: property.name,
          method: property.method,
          value: withoutSpans(property.value),
        })),
      };
    case 'get':
      return {
        kind: node.kind,
        object: withoutSpans(node.object),
        name: node.name,
      };
    case 'invoke':
      return {
        kind: node.kind,
        object: withoutSpans(node.object),
        name: node.name,
        index: node.index,
        width: node.width,
      };
    case 'while':
      return {
        kind: node.kind,
        condition: withoutSpans(node.condition),
        body: withoutSpans(node.body),
        state: withoutSpans(node.state),
      };
  }
}

function expectIr(source: string, expected: IrNode): void {
  expect(withoutSpans(desugar(source))).toEqual(withoutSpans(expected));
}

function expectUnsupported(
  source: string,
  construct: string,
  spanText?: string,
): void {
  const parsed = parseJavaScript(source);
  if (!parsed.ok) throw new Error(parsed.error.message);
  let error: unknown;
  try {
    desugarProgram(parsed.program);
  } catch (thrown) {
    error = thrown;
  }
  if (!(error instanceof UnsupportedConstructError)) {
    throw new Error(`expected UnsupportedConstructError for: ${source}`);
  }
  expect(error.construct).toBe(construct);
  if (spanText !== undefined) {
    expect(source.slice(error.span.start, error.span.end)).toBe(spanText);
  }
}

test('true desugars to a boolean literal', () => {
  expectIr('true', IrBool(true, s));
});

test('an integer literal desugars to an int', () => {
  expectIr('42', IrInt(42, s));
});

test('a negated integer literal folds to a negative int', () => {
  expectIr('-7', IrInt(-7, s));
});

test('an identity arrow desugars to a lambda', () => {
  expectIr('x => x', IrLam('x', IrVar('x', s), s));
});

test('a multi-parameter arrow curries', () => {
  expectIr('(a, b) => a', IrLam('a', IrLam('b', IrVar('a', s), s), s));
});

test('a manually curried arrow keeps its shape', () => {
  expectIr('x => y => x', IrLam('x', IrLam('y', IrVar('x', s), s), s));
});

test('applying an arrow desugars to an application', () => {
  expectIr('(x => x)(1)', IrApp(IrLam('x', IrVar('x', s), s), IrInt(1, s), s));
});

test('a multi-argument call curries left-nested', () => {
  expectIr(
    'f(a, b)',
    IrApp(IrApp(IrVar('f', s), IrVar('a', s), s), IrVar('b', s), s),
  );
});

test('logical not applies the not primitive', () => {
  expectIr('!x', IrApp(IrPrim('not', s), IrVar('x', s), s));
});

test('unary minus on a non-literal applies the negate primitive', () => {
  expectIr('-x', IrApp(IrPrim('negate', s), IrVar('x', s), s));
});

const binaryOperators: readonly (readonly [string, PrimOp])[] = [
  ['+', 'add'],
  ['-', 'subtract'],
  ['*', 'multiply'],
  ['/', 'divide'],
  ['%', 'modulo'],
  ['**', 'exponent'],
  ['<', 'lesser'],
  ['<=', 'lesser-or-equal'],
  ['>', 'greater'],
  ['>=', 'greater-or-equal'],
  ['===', 'equals'],
  ['!==', 'not-equals'],
  ['&&', 'and'],
  ['||', 'or'],
];

for (const [operator, op] of binaryOperators) {
  test(`a ${operator} b applies the ${op} primitive`, () => {
    expectIr(
      `a ${operator} b`,
      IrApp(IrApp(IrPrim(op, s), IrVar('a', s), s), IrVar('b', s), s),
    );
  });
}

test('a ternary desugars to an if node', () => {
  expectIr('a ? b : c', IrIf(IrVar('a', s), IrVar('b', s), IrVar('c', s), s));
});

test('a const binding desugars to applying a lambda', () => {
  expectIr(
    'const x = 1; x',
    IrApp(IrLam('x', IrVar('x', s), s), IrInt(1, s), s),
  );
});

test('const bindings chain in order', () => {
  expectIr(
    'const a = 1; const b = a; b',
    IrApp(
      IrLam('a', IrApp(IrLam('b', IrVar('b', s), s), IrVar('a', s), s), s),
      IrInt(1, s),
      s,
    ),
  );
});

test('a multi-declarator const folds like a sequence of declarations', () => {
  expect(withoutSpans(desugar('const a = 1, b = a; b'))).toEqual(
    withoutSpans(desugar('const a = 1; const b = a; b')),
  );
});

test('an arrow block body desugars its bindings and final return', () => {
  expectIr(
    'x => { const y = x; return y }',
    IrLam('x', IrApp(IrLam('y', IrVar('y', s), s), IrVar('x', s), s), s),
  );
});

test('a non-recursive function declaration binds without a fix', () => {
  expectIr(
    'function first(a, b) { return a } first(1, 2)',
    IrApp(
      IrLam(
        'first',
        IrApp(IrApp(IrVar('first', s), IrInt(1, s), s), IrInt(2, s), s),
        s,
      ),
      IrLam('a', IrLam('b', IrVar('a', s), s), s),
      s,
    ),
  );
});

test('a recursive function declaration is wrapped in a fix', () => {
  const n = IrVar('n', s);
  const body = IrIf(
    IrApp(IrApp(IrPrim('lesser-or-equal', s), n, s), IrInt(1, s), s),
    IrInt(1, s),
    IrApp(
      IrApp(IrPrim('multiply', s), n, s),
      IrApp(
        IrVar('fact', s),
        IrApp(IrApp(IrPrim('subtract', s), n, s), IrInt(1, s), s),
        s,
      ),
      s,
    ),
    s,
  );
  expectIr(
    'function fact(n) { return n <= 1 ? 1 : n * fact(n - 1) } fact(3)',
    IrApp(
      IrLam('fact', IrApp(IrVar('fact', s), IrInt(3, s), s), s),
      IrFix('fact', IrLam('n', body, s), s),
      s,
    ),
  );
});

test('a parameter shadowing the function name suppresses the fix', () => {
  expectIr(
    'function f(f) { return f(1) } f(x => x)',
    IrApp(
      IrLam('f', IrApp(IrVar('f', s), IrLam('x', IrVar('x', s), s), s), s),
      IrLam('f', IrApp(IrVar('f', s), IrInt(1, s), s), s),
      s,
    ),
  );
});

test('an object literal desugars to an object node in source order', () => {
  expectIr(
    '({ y: 3, x: 2 })',
    IrObject(
      [
        { name: 'y', value: IrInt(3, s), method: false, span: s },
        { name: 'x', value: IrInt(2, s), method: false, span: s },
      ],
      s,
    ),
  );
});

test('a shorthand property desugars to the variable it names', () => {
  expectIr(
    'const x = 1; ({ x })',
    IrApp(
      IrLam(
        'x',
        IrObject(
          [{ name: 'x', value: IrVar('x', s), method: false, span: s }],
          s,
        ),
        s,
      ),
      IrInt(1, s),
      s,
    ),
  );
});

test('a shorthand method desugars to a pre-method λthis, and this to its variable', () => {
  expectIr(
    '({ x: 2, scale(k) { return this.x * k } })',
    IrObject(
      [
        { name: 'x', value: IrInt(2, s), method: false, span: s },
        {
          name: 'scale',
          value: IrLam(
            'this',
            IrLam(
              'k',
              IrApp(
                IrApp(
                  IrPrim('multiply', s),
                  IrGet(IrVar('this', s), 'x', s),
                  s,
                ),
                IrVar('k', s),
                s,
              ),
              s,
            ),
            s,
          ),
          method: true,
          span: s,
        },
      ],
      s,
    ),
  );
});

test('an arrow property does not bind this', () => {
  expectIr(
    '({ f: (a) => this })',
    IrObject(
      [
        {
          name: 'f',
          value: IrLam('a', IrVar('this', s), s),
          method: false,
          span: s,
        },
      ],
      s,
    ),
  );
});

test('member access desugars to a get node', () => {
  expectIr('p.x', IrGet(IrVar('p', s), 'x', s));
  expectIr('p.x.y', IrGet(IrGet(IrVar('p', s), 'x', s), 'y', s));
});

test('a method call is a get applied to its arguments', () => {
  expectIr('p.m(1)', IrApp(IrGet(IrVar('p', s), 'm', s), IrInt(1, s), s));
});

test('an identifier carries its exact span', () => {
  expect(desugar('foo').span).toEqual({ start: 0, end: 3 });
});

test('each curried lambda spans from its parameter to the end of the arrow', () => {
  const source = '(a, b) => a';
  const ir = desugar(source);
  if (ir.kind !== 'lam' || ir.body.kind !== 'lam')
    throw new Error('expected nested lambdas');
  expect(ir.span).toEqual({ start: 0, end: source.length });
  expect(ir.body.span).toEqual({
    start: source.indexOf('b'),
    end: source.length,
  });
});

test('a const binding puts the declarator span on its lambda and application', () => {
  const source = 'const x = 1; x';
  const ir = desugar(source);
  if (ir.kind !== 'app') throw new Error('expected an application');
  const declarator = {
    start: source.indexOf('x'),
    end: source.indexOf('1') + 1,
  };
  expect(ir.span).toEqual(declarator);
  expect(ir.fn.span).toEqual(declarator);
});

test('a curried call spans grow argument by argument', () => {
  const source = 'f(a, b)';
  const ir = desugar(source);
  if (ir.kind !== 'app') throw new Error('expected an application');
  expect(ir.span).toEqual({ start: 0, end: source.length });
  expect(ir.fn.span).toEqual({ start: 0, end: source.indexOf('a') + 1 });
});

const binary = (op: PrimOp, left: IrNode, right: IrNode): IrNode =>
  IrApp(IrApp(IrPrim(op, s), left, s), right, s);

test('let binds like const', () => {
  expectIr('let x = 1; x', IrApp(IrLam('x', IrVar('x', s), s), IrInt(1, s), s));
});

test('an assignment statement rebinds for the statements after it', () => {
  expectIr(
    'let x = 1; x = 2; x',
    IrApp(
      IrLam('x', IrApp(IrLam('x', IrVar('x', s), s), IrInt(2, s), s), s),
      IrInt(1, s),
      s,
    ),
  );
});

test('compound assignment and update expand to their operator', () => {
  const rebound = (value: IrNode): IrNode =>
    IrApp(
      IrLam('x', IrApp(IrLam('x', IrVar('x', s), s), value, s), s),
      IrInt(1, s),
      s,
    );
  expectIr(
    'let x = 1; x += 2; x',
    rebound(binary('add', IrVar('x', s), IrInt(2, s))),
  );
  expectIr(
    'let x = 1; x++; x',
    rebound(binary('add', IrVar('x', s), IrInt(1, s))),
  );
  expectIr(
    'let x = 1; x--; x',
    rebound(binary('subtract', IrVar('x', s), IrInt(1, s))),
  );
});

test('a while over one assigned variable threads it bare', () => {
  expectIr(
    'let i = 0; while (i < 2) { i = i + 1 } i',
    IrApp(
      IrLam(
        'i',
        IrApp(
          IrLam('i', IrVar('i', s), s),
          IrWhile(
            IrLam('i', binary('lesser', IrVar('i', s), IrInt(2, s)), s),
            IrLam(
              'i',
              IrApp(
                IrLam('i', IrVar('i', s), s),
                binary('add', IrVar('i', s), IrInt(1, s)),
                s,
              ),
              s,
            ),
            IrVar('i', s),
            s,
          ),
          s,
        ),
        s,
      ),
      IrInt(0, s),
      s,
    ),
  );
});

test('a while over two assigned variables threads them as a record', () => {
  const property = (name: string): IrProperty => ({
    name,
    value: IrVar(name, s),
    method: false,
    span: s,
  });
  const pack = IrObject([property('a'), property('b')], s);
  const unpack = (inner: IrNode): IrNode =>
    IrApp(
      IrLam(
        'a',
        IrApp(IrLam('b', inner, s), IrGet(IrVar('#state', s), 'b', s), s),
        s,
      ),
      IrGet(IrVar('#state', s), 'a', s),
      s,
    );
  const bodyChain = IrApp(
    IrLam(
      'a',
      IrApp(
        IrLam('b', pack, s),
        binary('subtract', IrVar('b', s), IrInt(1, s)),
        s,
      ),
      s,
    ),
    binary('add', IrVar('a', s), IrInt(1, s)),
    s,
  );
  expectIr(
    'let a = 2; let b = 3; while (b !== 0) { a = a + 1; b = b - 1 } a',
    IrApp(
      IrLam(
        'a',
        IrApp(
          IrLam(
            'b',
            IrApp(
              IrLam('#state', unpack(IrVar('a', s)), s),
              IrWhile(
                IrLam(
                  '#state',
                  unpack(binary('not-equals', IrVar('b', s), IrInt(0, s))),
                  s,
                ),
                IrLam('#state', unpack(bodyChain), s),
                pack,
                s,
              ),
              s,
            ),
            s,
          ),
          IrInt(3, s),
          s,
        ),
        s,
      ),
      IrInt(2, s),
      s,
    ),
  );
});

test('a let declared inside a while body is a per-iteration local, not state', () => {
  const ir = desugar(
    'let a = 1; let b = 2; while (a < 9) { let t = a; a = a + b; b = t } a',
  );
  const packs: string[][] = [];
  const walk = (node: IrNode): void => {
    if (node.kind === 'while' && node.state.kind === 'object') {
      packs.push(node.state.properties.map(property => property.name));
    }
    switch (node.kind) {
      case 'lam':
        return walk(node.body);
      case 'app':
        walk(node.fn);
        return walk(node.arg);
      case 'while':
        walk(node.condition);
        walk(node.body);
        return walk(node.state);
      default:
        return;
    }
  };
  walk(ir);
  expect(packs).toEqual([['a', 'b']]);
});

test('an if statement over one assigned variable rebinds it from an IrIf', () => {
  const rebind = (value: IrNode): IrNode =>
    IrApp(IrLam('x', IrVar('x', s), s), value, s);
  expectIr(
    'let x = 1; if (x < 2) { x = 2 } else { x = 3 } x',
    IrApp(
      IrLam(
        'x',
        rebind(
          IrIf(
            binary('lesser', IrVar('x', s), IrInt(2, s)),
            rebind(IrInt(2, s)),
            rebind(IrInt(3, s)),
            s,
          ),
        ),
        s,
      ),
      IrInt(1, s),
      s,
    ),
  );
});

test('an if without an else keeps the variable unchanged on the other branch', () => {
  const rebind = (value: IrNode): IrNode =>
    IrApp(IrLam('x', IrVar('x', s), s), value, s);
  expectIr(
    'let x = 1; if (x < 2) { x = 2 } x',
    IrApp(
      IrLam(
        'x',
        rebind(
          IrIf(
            binary('lesser', IrVar('x', s), IrInt(2, s)),
            rebind(IrInt(2, s)),
            IrVar('x', s),
            s,
          ),
        ),
        s,
      ),
      IrInt(1, s),
      s,
    ),
  );
});

test('an if assigning two variables rebinds them from a record state', () => {
  const property = (name: string): IrProperty => ({
    name,
    value: IrVar(name, s),
    method: false,
    span: s,
  });
  const pack = IrObject([property('a'), property('b')], s);
  const unpack = (inner: IrNode): IrNode =>
    IrApp(
      IrLam(
        'a',
        IrApp(IrLam('b', inner, s), IrGet(IrVar('#state', s), 'b', s), s),
        s,
      ),
      IrGet(IrVar('#state', s), 'a', s),
      s,
    );
  expectIr(
    'let a = 1; let b = 2; if (a < b) { a = 3 } else { b = 4 } a',
    IrApp(
      IrLam(
        'a',
        IrApp(
          IrLam(
            'b',
            IrApp(
              IrLam('#state', unpack(IrVar('a', s)), s),
              IrIf(
                binary('lesser', IrVar('a', s), IrVar('b', s)),
                IrApp(IrLam('a', pack, s), IrInt(3, s), s),
                IrApp(IrLam('b', pack, s), IrInt(4, s), s),
                s,
              ),
              s,
            ),
            s,
          ),
          IrInt(2, s),
          s,
        ),
        s,
      ),
      IrInt(1, s),
      s,
    ),
  );
});

test('a guard if desugars exactly like the ternary', () => {
  expect(
    withoutSpans(desugar('x => { if (x < 0) { return 0 } return x + 1 }')),
  ).toEqual(withoutSpans(desugar('x => { return x < 0 ? 0 : x + 1 }')));
});

test('an if whose branches both return is the block tail', () => {
  expectIr(
    'x => { if (x < 0) { return 0 } else { return 1 } }',
    IrLam(
      'x',
      IrIf(
        binary('lesser', IrVar('x', s), IrInt(0, s)),
        IrInt(0, s),
        IrInt(1, s),
        s,
      ),
      s,
    ),
  );
});

test('a sometimes-returning if binds the continuation once as a join', () => {
  const jump = IrApp(IrVar('#join', s), IrVar('x', s), s);
  const rebindThenJump = (value: number): IrNode =>
    IrApp(IrLam('x', jump, s), IrInt(value, s), s);
  expectIr(
    'a => { let x = a; if (x < 9) { if (x < 0) { return 0 } x = 1 } else { x = 2 } return x + 7 }',
    IrLam(
      'a',
      IrApp(
        IrLam(
          'x',
          IrApp(
            IrLam(
              '#join',
              IrIf(
                binary('lesser', IrVar('x', s), IrInt(9, s)),
                IrIf(
                  binary('lesser', IrVar('x', s), IrInt(0, s)),
                  IrInt(0, s),
                  rebindThenJump(1),
                  s,
                ),
                rebindThenJump(2),
                s,
              ),
              s,
            ),
            IrLam('x', binary('add', IrVar('x', s), IrInt(7, s)), s),
            s,
          ),
          s,
        ),
        IrVar('a', s),
        s,
      ),
      s,
    ),
  );
});

test('a join with no assigned state takes an ignored placeholder', () => {
  const jump = IrApp(IrVar('#join', s), IrLam('#x', IrVar('#x', s), s), s);
  expectIr(
    'a => { if (a) { if (a) { return 1 } } return 2 }',
    IrLam(
      'a',
      IrApp(
        IrLam(
          '#join',
          IrIf(
            IrVar('a', s),
            IrIf(IrVar('a', s), IrInt(1, s), jump, s),
            jump,
            s,
          ),
          s,
        ),
        IrLam('#unused', IrInt(2, s), s),
        s,
      ),
      s,
    ),
  );
});

const unsupported: readonly (readonly [string, string, string?])[] = [
  ['1.5', 'non-integer literal 1.5', '1.5'],
  ['a == b', '== — use ==='],
  ['a != b', '!= — use !=='],
  ['var x = 1; x', 'var declaration — use let or const'],
  ['let x; x', 'let without an initializer', 'x'],
  ['"str"', 'string literal'],
  ['null', 'null'],
  ['[]', 'ArrayExpression'],
  [
    'x = 1',
    'assignment used as an expression — an assignment must be its own statement',
  ],
  ['x++', '++ used as an expression — it must be its own statement'],
  [
    'x.y = 1; 0',
    'assignment to a property — objects are immutable records',
    'x.y',
  ],
  ['const x = 1; x = 2; x', 'assignment to x, a const — declare it with let'],
  ['x = 2; x', 'assignment to x, which is not declared'],
  [
    'a => { a = 1; return a }',
    'assignment to a, a parameter — only let bindings are mutable',
  ],
  [
    'function f(a) { return a } f = 1; f(1)',
    'assignment to f, a function declaration',
  ],
  [
    'let x = 1; const f = a => { x = 2; return a }; f(x)',
    'assignment to x from a nested function — mutation across a function boundary has no encoding',
  ],
  [
    'let x = 1; const f = a => a + x; x = 2; f(0)',
    'closure over x, which is assigned later — the closure would keep the old value where JavaScript sees the new one',
  ],
  ['let x = 1; x ??= 2; x', '??= assignment'],
  ['() => 1', 'zero-parameter function'],
  ['function f() { return 1 } f(1)', 'zero-parameter function'],
  ['f()', 'zero-argument call'],
  ['f(...xs)', 'spread argument', '...xs'],
  ['x ?? y', '?? operator'],
  ['async x => x', 'async arrow function'],
  ['(x = 1) => x', 'default parameter value', 'x = 1'],
  ['(...xs) => xs', 'rest parameter', '...xs'],
  ['([a]) => a', 'destructuring pattern', '[a]'],
  ['const [a] = xs; a', 'destructuring pattern', '[a]'],
  ['x => { return }', 'return without a value'],
  [
    'x => { 1; return x }',
    'expression statement whose result is discarded',
    '1;',
  ],
  ['x => { return x; 1 }', 'unreachable code after return', '1'],
  ['x => { x }', 'block body without a final return'],
  [
    'const f = function () { return 1 }; f(1)',
    'function expression — use an arrow function or a function declaration',
  ],
  ['const x = 1;', 'program without a final result expression'],
  ['', 'program without a final result expression'],
  ['1; 2', 'expression statement whose result is discarded', '1;'],
  ['if (x) y;', 'program without a final result expression'],
  [
    'let x = 1; if (x < 2) {} x',
    'if whose branches assign no variable — the statement has no effect',
  ],
  [
    'a => { if (a) { x = 1 } else { return 2 } return a }',
    'assignment to x, which is not declared',
  ],
  [
    'a => { if (a) { return 1 } else { return 2 } return 3 }',
    'unreachable code after return',
    'return 3',
  ],
  ['a => { let x = 0; if (a) { x = 1 } }', 'block body without a final return'],
  [
    'a => { let x = 0; if (a) { if (a) { return 1 } x = 1 } }',
    'block body without a final return',
  ],
  [
    'a => { let x = a; while (x < 3) { if (a) { return x } x = x + 1 } return x }',
    'return inside a while body',
  ],
  ['while (x) {}', 'program without a final result expression'],
  [
    'let x = 1; while (x < 3) {} x',
    'while whose body assigns no variable — the loop can never progress',
  ],
  [
    'a => { let x = a; while (x < 3) { return x } return x }',
    'return inside a while body',
  ],
  [
    'a => { let x = a; while (x < 3) { x = x + 1; break } return x }',
    'break — fold the exit into the while condition',
  ],
  [
    'let x = 1; while (x < 3) { t = 1; let t = 0; x = t } x',
    'assignment to t before its declaration',
    't',
  ],
  ['typeof x', 'unary typeof'],
  ['({ ...o })', 'object spread', '...o'],
  ['({ [k]: 1 })', 'non-identifier property key', 'k'],
  ["({ 'a': 1 })", 'non-identifier property key', "'a'"],
  ['({ get x() { return 1 } })', 'getter property'],
  ['({ set x(v) { return v } })', 'setter property'],
  ['({ a: 1, a: 2 })', 'duplicate property a', 'a: 2'],
  ['({ m() { return 1 } })', 'zero-parameter method', 'm() { return 1 }'],
  ['({ async m(a) { return a } })', 'async method'],
  ['({ *m(a) { yield a } })', 'generator method'],
  [
    '({ f: function (a) { return a } })',
    'function expression — use an arrow function or a shorthand method',
  ],
  ['o?.x', 'optional chaining'],
  ['o[k]', 'computed property access — property names must be static'],
];

for (const [source, construct, spanText] of unsupported) {
  test(`${JSON.stringify(source)} is rejected as: ${construct}`, () => {
    expectUnsupported(source, construct, spanText);
  });
}
