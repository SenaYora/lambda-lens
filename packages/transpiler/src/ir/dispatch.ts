import { UnsupportedConstructError } from '../diagnostics';
import type { SourceSpan } from '../provenance';
import {
  IrApp,
  IrFix,
  type IrGet,
  IrIf,
  IrInt,
  IrInvoke,
  IrLam,
  type IrNode,
  IrObject,
  IrPrim,
  IrWhile,
  type PrimOp,
} from './ir';

type Type =
  | { readonly kind: 'number'; readonly width: Width }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'arrow'; readonly param: Type; readonly result: Type }
  | { readonly kind: 'record'; readonly fields: ReadonlyMap<string, Type> }
  | { readonly kind: 'variable'; binding: Type | null };

interface Width {
  integer: boolean;
  parent: Width | null;
}

function freshWidth(integer = false): Width {
  return { integer, parent: null };
}

function widthRoot(width: Width): Width {
  let current = width;
  while (current.parent) current = current.parent;
  return current;
}

function mergeWidths(a: Width, b: Width): void {
  const left = widthRoot(a);
  const right = widthRoot(b);
  if (left === right) return;
  right.parent = left;
  left.integer = left.integer || right.integer;
}

function isNatural(width: Width): boolean {
  return !widthRoot(width).integer;
}

function numberOf(width: Width): Type {
  return { kind: 'number', width };
}

export type ValueKind = 'natural' | 'integer' | 'boolean';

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
  // Records are closed: same property set or nothing — a slot term is
  // built for one exact layout, so "same fields plus one more" is a
  // different shape, not a subtype.
  if (left.kind === 'record' && right.kind === 'record') {
    const matched = seen.get(left) ?? new Set<Type>();
    if (matched.has(right)) return;
    matched.add(right);
    seen.set(left, matched);
    if (left.fields.size !== right.fields.size) {
      throw new TypeConflict(left, right);
    }
    for (const [name, field] of left.fields) {
      const other = right.fields.get(name);
      if (!other) throw new TypeConflict(left, right);
      unify(field, other, seen);
    }
    return;
  }
  if (left.kind === 'number' && right.kind === 'number') {
    mergeWidths(left.width, right.width);
    return;
  }
  if (left.kind === right.kind) return;
  throw new TypeConflict(left, right);
}

function describe(type: Type): string {
  const resolved = resolve(type);
  switch (resolved.kind) {
    case 'number':
      return 'a number';
    case 'boolean':
      return 'a boolean';
    case 'arrow':
      return 'a function';
    case 'record':
      return resolved.fields.size === 0
        ? 'an empty object'
        : `an object { ${[...resolved.fields.keys()].join(', ')} }`;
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

const BOOLEAN_OPERATOR = arrow(BOOLEAN, arrow(BOOLEAN, BOOLEAN));

type DispatchedOp = 'equals' | 'not-equals' | 'and' | 'or' | 'not';

type NumericOp = Exclude<
  PrimOp,
  DispatchedOp | 'boolean-equals' | 'boolean-not-equals'
>;

const WIDENING_OPS: ReadonlySet<PrimOp> = new Set(['subtract', 'negate']);

function numericSignature(op: NumericOp, width: Width): Type {
  const operand = numberOf(width);
  switch (op) {
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
    case 'modulo':
    case 'exponent':
    case 'integer-and':
    case 'integer-or':
      return arrow(operand, arrow(operand, operand));
    case 'negate':
      return arrow(operand, operand);
    case 'lesser':
    case 'lesser-or-equal':
    case 'greater':
    case 'greater-or-equal':
      return arrow(operand, arrow(operand, BOOLEAN));
    case 'integer-not':
      return arrow(operand, BOOLEAN);
  }
}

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

interface PropertyUse {
  readonly node: IrGet;
  readonly object: Type;
  readonly result: Type;
}

interface Context {
  readonly narrow: boolean;
  readonly uses: Map<IrPrim, OperandUse>;
  readonly widths: Map<IrInt | IrPrim, Width>;
  readonly gets: PropertyUse[];
  readonly slots: Map<
    IrGet,
    { readonly index: number; readonly width: number }
  >;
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
    if (resolve(left).kind === 'record' || resolve(right).kind === 'record') {
      return new UnsupportedConstructError(
        `${operator} on an object — reference equality has no encoding`,
        span,
      );
    }
    const answer = op === 'equals' ? 'false' : 'true';
    return new UnsupportedConstructError(
      `${operator} between ${describe(left)} and ${describe(right)} — always ${answer}; write ${answer}`,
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
    case 'int': {
      const width =
        ctx.widths.get(node) ?? freshWidth(node.value < 0 || !ctx.narrow);
      ctx.widths.set(node, width);
      return numberOf(width);
    }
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
      if (node.op === 'boolean-equals' || node.op === 'boolean-not-equals') {
        return BOOLEAN_OPERATOR;
      }
      const width =
        ctx.widths.get(node) ??
        freshWidth(WIDENING_OPS.has(node.op) || !ctx.narrow);
      ctx.widths.set(node, width);
      return numericSignature(node.op, width);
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
    case 'object': {
      // Slot order is canonical — property names sorted — so two literals
      // with the same shape agree on every slot index regardless of the
      // order the source wrote them in.
      const fields = new Map<string, Type>();
      for (const name of node.properties.map(p => p.name).sort()) {
        if (fields.has(name)) {
          throw new UnsupportedConstructError(
            `duplicate property ${name}`,
            node.span,
          );
        }
        fields.set(name, variable());
      }
      const record: Type = { kind: 'record', fields };
      for (const property of node.properties) {
        const slot = fields.get(property.name);
        if (!slot) throw new Error('property vanished from its own record');
        if (property.method) {
          if (property.value.kind !== 'lam') {
            throw new Error('a method property must be a this-lambda');
          }
          // The slot holds what invocation answers: the pre-method's body
          // with `this` typed as the record itself — recursive, which the
          // missing occurs check permits by design.
          unifyOrReject(
            slot,
            infer(property.value.body, extend(env, 'this', record), ctx),
            property.span,
          );
        } else {
          unifyOrReject(slot, infer(property.value, env, ctx), property.span);
        }
      }
      return record;
    }
    case 'get': {
      const object = infer(node.object, env, ctx);
      const result = variable();
      ctx.gets.push({ node, object, result });
      return result;
    }
    case 'invoke':
      throw new Error('invoke appears only after resolution');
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
    case 'while': {
      const state = infer(node.state, env, ctx);
      const answer = variable();
      unifyOrReject(
        infer(node.condition, env, ctx),
        arrow(state, answer),
        node.condition.span,
      );
      try {
        unify(answer, BOOLEAN);
      } catch (error) {
        if (error instanceof TypeConflict) {
          throw new UnsupportedConstructError(
            `a condition must be a boolean — got ${describe(answer)}`,
            node.condition.span,
          );
        }
        throw error;
      }
      unifyOrReject(
        infer(node.body, env, ctx),
        arrow(state, state),
        node.body.span,
      );
      return state;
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
    readonly number: PrimOp;
    readonly boolean: PrimOp;
    readonly onFunction: string;
    readonly onObject: string;
  }
> = {
  equals: {
    number: 'equals',
    boolean: 'boolean-equals',
    onFunction: 'reference equality has no encoding',
    onObject: 'reference equality has no encoding',
  },
  'not-equals': {
    number: 'not-equals',
    boolean: 'boolean-not-equals',
    onFunction: 'reference equality has no encoding',
    onObject: 'reference equality has no encoding',
  },
  and: {
    number: 'integer-and',
    boolean: 'and',
    onFunction: 'a function is always truthy; write the right operand',
    onObject: 'an object is always truthy; write the right operand',
  },
  or: {
    number: 'integer-or',
    boolean: 'or',
    onFunction: 'a function is always truthy; write the left operand',
    onObject: 'an object is always truthy; write the left operand',
  },
  not: {
    number: 'integer-not',
    boolean: 'not',
    onFunction: 'a function is always truthy; write false',
    onObject: 'an object is always truthy; write false',
  },
};

/**
 * Property accesses resolve after inference, when every object's shape
 * has been pinned down by the literals that flowed into it. Recorded
 * order is innermost-first (infer visits the object before returning the
 * access), so a chain like o.a.b resolves a's field type before b needs
 * it. The slot is the property's position among the sorted names — the
 * same canonical order the object literal encodes.
 */
function resolveProperties(ctx: Context): void {
  for (const { node, object, result } of ctx.gets) {
    const objType = resolve(object);
    if (objType.kind !== 'record') {
      throw new UnsupportedConstructError(
        objType.kind === 'variable'
          ? `.${node.name} on an object of unknown shape`
          : `.${node.name} on ${describe(objType)}`,
        node.span,
      );
    }
    const field = objType.fields.get(node.name);
    if (!field) {
      throw new UnsupportedConstructError(
        `.${node.name} does not exist on ${describe(objType)}`,
        node.span,
      );
    }
    unifyOrReject(field, result, node.span);
    const names = [...objType.fields.keys()];
    ctx.slots.set(node, {
      index: names.indexOf(node.name),
      width: names.length,
    });
  }
}

function dispatch(
  prim: IrPrim,
  op: DispatchedOp,
  ctx: Context,
): { readonly op: PrimOp; readonly natural: boolean } {
  const use = ctx.uses.get(prim);
  if (!use) throw new Error('dispatched prim was never inferred');
  const operator = OPERATORS[op];
  const target = TARGETS[op];
  const operand = resolve(use.operand);
  switch (operand.kind) {
    case 'number':
      return { op: target.number, natural: isNatural(operand.width) };
    case 'boolean':
      return { op: target.boolean, natural: false };
    case 'arrow':
      throw new UnsupportedConstructError(
        `${operator} on a function — ${target.onFunction}`,
        use.span,
      );
    case 'record':
      throw new UnsupportedConstructError(
        `${operator} on an object — ${target.onObject}`,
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
 *
 * The same inference resolves property access: an object literal's shape
 * is a closed record type, unification pins the shape of every value a
 * `.name` is asked of, and each IrGet is rewritten to a slot-addressed
 * IrInvoke — index and width, name kept only for display. Object
 * literals come back with their properties in canonical slot order
 * (names sorted). Rejected: access on a value no literal ever shapes,
 * access on a non-object, a property the shape lacks, one term used at
 * two different shapes, and `===` / `!` / `&&` / `||` on objects
 * (reference equality has no encoding; an object is always truthy).
 */
export interface ResolveResult {
  readonly ir: IrNode;
  readonly result: ValueKind | null;
}

export interface ResolveOptions {
  readonly narrow?: boolean;
}

export function resolveOperators(
  ir: IrNode,
  options?: ResolveOptions,
): ResolveResult {
  const ctx: Context = {
    narrow: options?.narrow ?? true,
    uses: new Map(),
    widths: new Map(),
    gets: [],
    slots: new Map(),
    free: new Map(),
  };
  const program = infer(ir, new Map(), ctx);
  resolveProperties(ctx);
  const naturalOf = (node: IrInt | IrPrim): boolean => {
    const width = ctx.widths.get(node);
    return width !== undefined && isNatural(width);
  };
  const rebuild = (node: IrNode): IrNode => {
    switch (node.kind) {
      case 'var':
      case 'bool':
        return node;
      case 'int':
        return IrInt(node.value, node.span, naturalOf(node));
      case 'prim': {
        if (isDispatched(node.op)) {
          const target = dispatch(node, node.op, ctx);
          return IrPrim(target.op, node.span, target.natural);
        }
        return IrPrim(node.op, node.span, naturalOf(node));
      }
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
      case 'object':
        return IrObject(
          [...node.properties]
            .sort((a, b) => (a.name < b.name ? -1 : 1))
            .map(property => ({
              ...property,
              value: rebuild(property.value),
            })),
          node.span,
        );
      case 'get': {
        const slot = ctx.slots.get(node);
        if (!slot) throw new Error('property access was never inferred');
        return IrInvoke(
          rebuild(node.object),
          node.name,
          slot.index,
          slot.width,
          node.span,
        );
      }
      case 'invoke':
        return IrInvoke(
          rebuild(node.object),
          node.name,
          node.index,
          node.width,
          node.span,
        );
      case 'while':
        return IrWhile(
          rebuild(node.condition),
          rebuild(node.body),
          rebuild(node.state),
          node.span,
        );
    }
  };
  const rebuilt = rebuild(ir);
  const resolved = resolve(program);
  const result: ValueKind | null =
    resolved.kind === 'number'
      ? isNatural(resolved.width)
        ? 'natural'
        : 'integer'
      : resolved.kind === 'boolean'
        ? 'boolean'
        : null;
  return { ir: rebuilt, result };
}
