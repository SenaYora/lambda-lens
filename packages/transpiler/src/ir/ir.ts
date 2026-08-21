import type { SourceSpan } from '../provenance';

export type PrimOp =
  | 'add'
  | 'and'
  | 'boolean-equals'
  | 'boolean-not-equals'
  | 'divide'
  | 'equals'
  | 'exponent'
  | 'greater'
  | 'greater-or-equal'
  | 'integer-and'
  | 'integer-not'
  | 'integer-or'
  | 'lesser'
  | 'lesser-or-equal'
  | 'modulo'
  | 'multiply'
  | 'negate'
  | 'not'
  | 'not-equals'
  | 'or'
  | 'subtract';

export interface IrVar {
  readonly kind: 'var';
  readonly name: string;
  readonly span: SourceSpan;
}

export interface IrLam {
  readonly kind: 'lam';
  readonly param: string;
  readonly body: IrNode;
  readonly span: SourceSpan;
}

export interface IrApp {
  readonly kind: 'app';
  readonly fn: IrNode;
  readonly arg: IrNode;
  readonly span: SourceSpan;
}

export interface IrBool {
  readonly kind: 'bool';
  readonly value: boolean;
  readonly span: SourceSpan;
}

export interface IrInt {
  readonly kind: 'int';
  readonly value: number;
  /** Narrowed by resolveOperators: no negation or subtraction reaches it. */
  readonly natural: boolean;
  readonly span: SourceSpan;
}

export interface IrPrim {
  readonly kind: 'prim';
  readonly op: PrimOp;
  /** Narrowed by resolveOperators: the operands are naturals. */
  readonly natural: boolean;
  readonly span: SourceSpan;
}

export interface IrIf {
  readonly kind: 'if';
  readonly condition: IrNode;
  readonly consequent: IrNode;
  readonly alternative: IrNode;
  readonly span: SourceSpan;
}

export interface IrFix {
  readonly kind: 'fix';
  readonly name: string;
  readonly body: IrNode;
  readonly span: SourceSpan;
}

export interface IrProperty {
  readonly name: string;
  /** For a method, the pre-method λthis. …; for a field, the bare value. */
  readonly value: IrNode;
  readonly method: boolean;
  readonly span: SourceSpan;
}

export interface IrObject {
  readonly kind: 'object';
  readonly properties: readonly IrProperty[];
  readonly span: SourceSpan;
}

/** Property access by name — resolved to an IrInvoke by resolveOperators. */
export interface IrGet {
  readonly kind: 'get';
  readonly object: IrNode;
  readonly name: string;
  readonly span: SourceSpan;
}

/** Slot-resolved property access: encodes as objects.invoke(index, width). */
export interface IrInvoke {
  readonly kind: 'invoke';
  readonly object: IrNode;
  /** Kept for display only — the encoding is positional. */
  readonly name: string;
  readonly index: number;
  readonly width: number;
  readonly span: SourceSpan;
}

/** Encodes as WHILE condition body state — condition and body are λstate. */
export interface IrWhile {
  readonly kind: 'while';
  readonly condition: IrNode;
  readonly body: IrNode;
  readonly state: IrNode;
  readonly span: SourceSpan;
}

export type IrNode =
  | IrVar
  | IrLam
  | IrApp
  | IrBool
  | IrInt
  | IrPrim
  | IrIf
  | IrFix
  | IrObject
  | IrGet
  | IrInvoke
  | IrWhile;

export function IrVar(name: string, span: SourceSpan): IrVar {
  return { kind: 'var', name, span };
}

export function IrLam(param: string, body: IrNode, span: SourceSpan): IrLam {
  return { kind: 'lam', param, body, span };
}

export function IrApp(fn: IrNode, arg: IrNode, span: SourceSpan): IrApp {
  return { kind: 'app', fn, arg, span };
}

export function IrBool(value: boolean, span: SourceSpan): IrBool {
  return { kind: 'bool', value, span };
}

export function IrInt(value: number, span: SourceSpan, natural = false): IrInt {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`IrInt requires a safe integer, got ${value}`);
  }
  return { kind: 'int', value, natural, span };
}

export function IrPrim(op: PrimOp, span: SourceSpan, natural = false): IrPrim {
  return { kind: 'prim', op, natural, span };
}

export function IrIf(
  condition: IrNode,
  consequent: IrNode,
  alternative: IrNode,
  span: SourceSpan,
): IrIf {
  return { kind: 'if', condition, consequent, alternative, span };
}

export function IrFix(name: string, body: IrNode, span: SourceSpan): IrFix {
  return { kind: 'fix', name, body, span };
}

export function IrObject(
  properties: readonly IrProperty[],
  span: SourceSpan,
): IrObject {
  return { kind: 'object', properties, span };
}

export function IrGet(object: IrNode, name: string, span: SourceSpan): IrGet {
  return { kind: 'get', object, name, span };
}

export function IrInvoke(
  object: IrNode,
  name: string,
  index: number,
  width: number,
  span: SourceSpan,
): IrInvoke {
  return { kind: 'invoke', object, name, index, width, span };
}

export function IrWhile(
  condition: IrNode,
  body: IrNode,
  state: IrNode,
  span: SourceSpan,
): IrWhile {
  return { kind: 'while', condition, body, state, span };
}

/** Free occurrences in order of appearance; IrLam params and IrFix names bind. */
export function freeVariables(ir: IrNode): readonly IrVar[] {
  const found: IrVar[] = [];
  const walk = (node: IrNode, bound: readonly string[]): void => {
    switch (node.kind) {
      case 'var':
        if (!bound.includes(node.name)) found.push(node);
        return;
      case 'lam':
        walk(node.body, [...bound, node.param]);
        return;
      case 'app':
        walk(node.fn, bound);
        walk(node.arg, bound);
        return;
      case 'if':
        walk(node.condition, bound);
        walk(node.consequent, bound);
        walk(node.alternative, bound);
        return;
      case 'fix':
        walk(node.body, [...bound, node.name]);
        return;
      case 'object':
        for (const property of node.properties) walk(property.value, bound);
        return;
      case 'get':
      case 'invoke':
        walk(node.object, bound);
        return;
      case 'while':
        walk(node.condition, bound);
        walk(node.body, bound);
        walk(node.state, bound);
        return;
      case 'bool':
      case 'int':
      case 'prim':
        return;
    }
  };
  walk(ir, []);
  return found;
}
