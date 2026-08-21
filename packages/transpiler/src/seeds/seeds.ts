import type { RedexPath } from '@lambda-lens/core';

import type { PrimOp, ValueKind } from '../ir';

export type ResultKind = ValueKind;

export type SeedKind = 'natural' | 'integer' | 'boolean' | 'operator';

export interface EncodingSeed {
  readonly path: RedexPath;
  readonly kind: SeedKind;
  readonly label: string;
  readonly op?: PrimOp;
  readonly natural?: boolean;
  readonly result?: ResultKind;
}

export function naturalSeed(path: RedexPath, value: number): EncodingSeed {
  return { path, kind: 'natural', label: String(value) };
}

export function integerSeed(path: RedexPath, value: number): EncodingSeed {
  return { path, kind: 'integer', label: String(value) };
}

export function booleanSeed(path: RedexPath, value: boolean): EncodingSeed {
  return { path, kind: 'boolean', label: String(value) };
}

export function operatorSeed(
  path: RedexPath,
  op: PrimOp,
  natural: boolean,
): EncodingSeed {
  return {
    path,
    kind: 'operator',
    label: operatorLabel(op),
    op,
    natural,
    result: operatorResult(op, natural),
  };
}

function operatorLabel(op: PrimOp): string {
  switch (op) {
    case 'add':
      return '+';
    case 'subtract':
    case 'negate':
      return '-';
    case 'multiply':
      return '*';
    case 'divide':
      return '/';
    case 'modulo':
      return '%';
    case 'exponent':
      return '**';
    case 'lesser':
      return '<';
    case 'lesser-or-equal':
      return '<=';
    case 'greater':
      return '>';
    case 'greater-or-equal':
      return '>=';
    case 'equals':
    case 'boolean-equals':
      return '===';
    case 'not-equals':
    case 'boolean-not-equals':
      return '!==';
    case 'and':
    case 'integer-and':
      return '&&';
    case 'or':
    case 'integer-or':
      return '||';
    case 'not':
    case 'integer-not':
      return '!';
  }
}

function operatorResult(op: PrimOp, natural: boolean): ResultKind {
  switch (op) {
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
    case 'modulo':
    case 'exponent':
    case 'negate':
    case 'integer-and':
    case 'integer-or':
      return natural ? 'natural' : 'integer';
    case 'lesser':
    case 'lesser-or-equal':
    case 'greater':
    case 'greater-or-equal':
    case 'equals':
    case 'not-equals':
    case 'boolean-equals':
    case 'boolean-not-equals':
    case 'and':
    case 'or':
    case 'not':
    case 'integer-not':
      return 'boolean';
  }
}
