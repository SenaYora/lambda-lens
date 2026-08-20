import { UnsupportedConstructError } from '../diagnostics';
import type { SourceSpan } from '../provenance';
import {
  IrApp,
  IrFix,
  IrIf,
  IrLam,
  type IrNode,
  IrPrim,
  type PrimOp,
} from './ir';

type Type =
  | { readonly kind: 'integer' }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'arrow'; readonly param: Type; readonly result: Type }
  | { readonly kind: 'variable'; binding: Type | null };

const INTEGER: Type = { kind: 'integer' };
const BOOLEAN: Type = { kind: 'boolean' };

function arrow(param: Type, result: Type): Type {
  return { kind: 'arrow', param, result };
}

function variable(): Type {
  return { kind: 'variable', binding: null };
}

function resolve(type: Type): Type {
  let current = type;
  while (current.kind === 'variable' && current.binding) {
    current = current.binding;
  }
  return current;
}

class TypeConflict extends Error {
  constructor(
    readonly left: Type,
    readonly right: Type,
  ) {
    super('type conflict');
  }
}

/**
 * No occurs check: self-application is legal in the untyped calculus, so a
 * variable may be bound to a type containing itself. The `seen` pairs stop
 * the resulting cyclic arrows from recursing forever.
 */
function unify(a: Type, b: Type, seen: Map<Type, Set<Type>> = new Map()): void {
  const left = resolve(a);
  const right = resolve(b);
  if (left === right) return;
  if (left.kind === 'variable') {
    left.binding = right;
    return;
  }
  if (right.kind === 'variable') {
    right.binding = left;
    return;
  }
  if (left.kind === 'arrow' && right.kind === 'arrow') {
    const matched = seen.get(left) ?? new Set<Type>();
    if (matched.has(right)) return;
    matched.add(right);
    seen.set(left, matched);
    unify(left.param, right.param, seen);
    unify(left.result, right.result, seen);
    return;
  }
  if (left.kind === right.kind) return;
  throw new TypeConflict(left, right);
}

function describe(type: Type): string {
  switch (resolve(type).kind) {
    case 'integer':
      return 'a number';
    case 'boolean':
      return 'a boolean';
    case 'arrow':
      return 'a function';
    case 'variable':
      return 'an unknown';
  }
}

function unifyOrReject(a: Type, b: Type, span: SourceSpan): void {
  try {
    unify(a, b);
  } catch (error) {
    if (error instanceof TypeConflict) {
      throw new UnsupportedConstructError(
        `type mismatch: ${describe(error.left)} vs ${describe(error.right)}`,
        span,
      );
    }
    throw error;
  }
}

const INTEGER_OPERATOR = arrow(INTEGER, arrow(INTEGER, INTEGER));
const COMPARISON = arrow(INTEGER, arrow(INTEGER, BOOLEAN));
const BOOLEAN_OPERATOR = arrow(BOOLEAN, arrow(BOOLEAN, BOOLEAN));

type DispatchedOp = 'equals' | 'not-equals' | 'and' | 'or' | 'not';

const PRIM_SIGNATURES: Record<Exclude<PrimOp, DispatchedOp>, Type> = {
  add: INTEGER_OPERATOR,
  subtract: INTEGER_OPERATOR,
  multiply: INTEGER_OPERATOR,
  divide: INTEGER_OPERATOR,
  modulo: INTEGER_OPERATOR,
  exponent: INTEGER_OPERATOR,
  negate: arrow(INTEGER, INTEGER),
  lesser: COMPARISON,
  'lesser-or-equal': COMPARISON,
  greater: COMPARISON,
  'greater-or-equal': COMPARISON,
  'integer-and': INTEGER_OPERATOR,
  'integer-or': INTEGER_OPERATOR,
  'integer-not': arrow(INTEGER, BOOLEAN),
  'boolean-equals': BOOLEAN_OPERATOR,
  'boolean-not-equals': BOOLEAN_OPERATOR,
};

const OPERATORS: Record<DispatchedOp, string> = {
  equals: '===',
  'not-equals': '!==',
  and: '&&',
  or: '||',
  not: '!',
};

function isDispatched(op: PrimOp): op is DispatchedOp {
  return op in OPERATORS;
}

function isBinaryDispatched(op: PrimOp): op is Exclude<DispatchedOp, 'not'> {
  return isDispatched(op) && op !== 'not';
}

/**
 * The operand type is shared by both sides; only `&&` / `||` also return it
 * — they answer one of their operands, where `===` and `!` answer a boolean.
 */
function signatureOf(op: DispatchedOp, operand: Type): Type {
  switch (op) {
    case 'equals':
    case 'not-equals':
      return arrow(operand, arrow(operand, BOOLEAN));
    case 'and':
    case 'or':
      return arrow(operand, arrow(operand, operand));
    case 'not':
      return arrow(operand, BOOLEAN);
  }
}

interface OperandUse {
  readonly operand: Type;
  readonly span: SourceSpan;
}

interface Context {
  readonly uses: Map<IrPrim, OperandUse>;
  readonly free: Map<string, Type>;
}

type Environment = ReadonlyMap<string, Type>;

function extend(env: Environment, name: string, type: Type): Environment {
  return new Map(env).set(name, type);
}

function rejectedOperands(
  op: Exclude<DispatchedOp, 'not'>,
  left: Type,
  right: Type,
  span: SourceSpan,
): UnsupportedConstructError {
  const operator = OPERATORS[op];
  if (op === 'equals' || op === 'not-equals') {
    if (resolve(left).kind === 'arrow' || resolve(right).kind === 'arrow') {
      return new UnsupportedConstructError(
        `${operator} on a function — reference equality has no encoding`,
        span,
      );
    }
    const answer = op === 'equals' ? 'false' : 'true';
    return new UnsupportedConstructError(
      `${operator} between a number and a boolean — always ${answer}; write ${answer}`,
      span,
    );
  }
  return new UnsupportedConstructError(
    `${operator} between ${describe(left)} and ${describe(right)} — one term cannot return both`,
    span,
  );
}

function infer(node: IrNode, env: Environment, ctx: Context): Type {
  switch (node.kind) {
    case 'int':
      return INTEGER;
    case 'bool':
      return BOOLEAN;
    case 'var': {
      const bound = env.get(node.name) ?? ctx.free.get(node.name);
      if (bound) return bound;
      const type = variable();
      ctx.free.set(node.name, type);
      return type;
    }
    case 'prim': {
      if (isDispatched(node.op)) {
        const use = ctx.uses.get(node) ?? {
          operand: variable(),
          span: node.span,
        };
        ctx.uses.set(node, use);
        return signatureOf(node.op, use.operand);
      }
      return PRIM_SIGNATURES[node.op];
    }
    case 'lam': {
      const param = variable();
      return arrow(
        param,
        infer(node.body, extend(env, node.param, param), ctx),
      );
    }
    case 'fix': {
      const self = arrow(variable(), variable());
      const body = infer(node.body, extend(env, node.name, self), ctx);
      unifyOrReject(self, body, node.span);
      return body;
    }
    case 'if': {
      const condition = infer(node.condition, env, ctx);
      try {
        unify(condition, BOOLEAN);
      } catch (error) {
        if (error instanceof TypeConflict) {
          throw new UnsupportedConstructError(
            `a condition must be a boolean — got ${describe(condition)}`,
            node.condition.span,
          );
        }
        throw error;
      }
      const consequent = infer(node.consequent, env, ctx);
      unifyOrReject(consequent, infer(node.alternative, env, ctx), node.span);
      return consequent;
    }
    case 'app': {
      const { fn } = node;
      if (fn.kind === 'lam') {
        const argument = infer(node.arg, env, ctx);
        return infer(fn.body, extend(env, fn.param, argument), ctx);
      }
      if (fn.kind === 'prim' && fn.op === 'not') {
        const operand = infer(node.arg, env, ctx);
        ctx.uses.set(fn, { operand, span: node.span });
        return BOOLEAN;
      }
      if (
        fn.kind === 'app' &&
        fn.fn.kind === 'prim' &&
        isBinaryDispatched(fn.fn.op)
      ) {
        const op = fn.fn.op;
        const left = infer(fn.arg, env, ctx);
        const right = infer(node.arg, env, ctx);
        ctx.uses.set(fn.fn, { operand: left, span: node.span });
        try {
          unify(left, right);
        } catch (error) {
          if (error instanceof TypeConflict) {
            throw rejectedOperands(op, left, right, node.span);
          }
          throw error;
        }
        return op === 'and' || op === 'or' ? left : BOOLEAN;
      }
      const fnType = infer(fn, env, ctx);
      const argument = infer(node.arg, env, ctx);
      const result = variable();
      unifyOrReject(fnType, arrow(argument, result), node.span);
      return result;
    }
  }
}

const TARGETS: Record<
  DispatchedOp,
  {
    readonly integer: PrimOp;
    readonly boolean: PrimOp;
    readonly onFunction: string;
  }
> = {
  equals: {
    integer: 'equals',
    boolean: 'boolean-equals',
    onFunction: 'reference equality has no encoding',
  },
  'not-equals': {
    integer: 'not-equals',
    boolean: 'boolean-not-equals',
    onFunction: 'reference equality has no encoding',
  },
  and: {
    integer: 'integer-and',
    boolean: 'and',
    onFunction: 'a function is always truthy; write the right operand',
  },
  or: {
    integer: 'integer-or',
    boolean: 'or',
    onFunction: 'a function is always truthy; write the left operand',
  },
  not: {
    integer: 'integer-not',
    boolean: 'not',
    onFunction: 'a function is always truthy; write false',
  },
};

function dispatch(prim: IrPrim, op: DispatchedOp, ctx: Context): PrimOp {
  const use = ctx.uses.get(prim);
  if (!use) throw new Error('dispatched prim was never inferred');
  const operator = OPERATORS[op];
  const target = TARGETS[op];
  switch (resolve(use.operand).kind) {
    case 'integer':
      return target.integer;
    case 'boolean':
      return target.boolean;
    case 'arrow':
      throw new UnsupportedConstructError(
        `${operator} on a function — ${target.onFunction}`,
        use.span,
      );
    case 'variable':
      throw new UnsupportedConstructError(
        op === 'not'
          ? '! on an operand of unknown type'
          : `${operator} between operands of unknown type`,
        use.span,
      );
  }
}

/**
 * JS `===`, `!`, `&&` and `||` each need a different term depending on what
 * they operate on. Desugar emits one generic prim per operator; this pass
 * infers types by unification — literals and operator signatures seed them,
 * and every application, binding, `if` and comparison propagates them, so a
 * call site types the parameters of the function it calls — then rewrites
 * each prim to the encoding for its operand type. `===` / `!==` on booleans
 * become `boolean-equals` / `boolean-not-equals`. `!`, `&&` and `||` on
 * booleans keep the boolean terms; on integers they become `integer-not`,
 * `integer-and` and `integer-or`, the truthiness forms that preserve JS's
 * exact semantics — `!n` asks "is n zero", and `a && b` / `a || b` answer
 * one of their operands (`5 && 3` is 3, not true). Operations no honest
 * term exists for are rejected: mixed number/boolean operands (for `===`
 * constantly false, for `&&` / `||` a result of no single type), functions
 * (reference equality has no encoding; a function is always truthy, so the
 * logical operators collapse to a constant — write it directly), operands
 * no use ever pins down, and type conflicts anywhere else (`1 + true`),
 * which JS resolves by coercion.
 */
export function resolveOperators(ir: IrNode): IrNode {
  const ctx: Context = { uses: new Map(), free: new Map() };
  infer(ir, new Map(), ctx);
  const rebuild = (node: IrNode): IrNode => {
    switch (node.kind) {
      case 'var':
      case 'bool':
      case 'int':
        return node;
      case 'prim':
        return isDispatched(node.op)
          ? IrPrim(dispatch(node, node.op, ctx), node.span)
          : node;
      case 'lam':
        return IrLam(node.param, rebuild(node.body), node.span);
      case 'fix':
        return IrFix(node.name, rebuild(node.body), node.span);
      case 'if':
        return IrIf(
          rebuild(node.condition),
          rebuild(node.consequent),
          rebuild(node.alternative),
          node.span,
        );
      case 'app':
        return IrApp(rebuild(node.fn), rebuild(node.arg), node.span);
    }
  };
  return rebuild(ir);
}
