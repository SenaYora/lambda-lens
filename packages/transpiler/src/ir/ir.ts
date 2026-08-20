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
  readonly span: SourceSpan;
}

export interface IrPrim {
  readonly kind: 'prim';
  readonly op: PrimOp;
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

export type IrNode =
  IrVar | IrLam | IrApp | IrBool | IrInt | IrPrim | IrIf | IrFix;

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

export function IrInt(value: number, span: SourceSpan): IrInt {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`IrInt requires a safe integer, got ${value}`);
  }
  return { kind: 'int', value, span };
}

export function IrPrim(op: PrimOp, span: SourceSpan): IrPrim {
  return { kind: 'prim', op, span };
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
      case 'bool':
      case 'int':
      case 'prim':
        return;
    }
  };
  walk(ir, []);
  return found;
}
