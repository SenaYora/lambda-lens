import {
  App,
  churchEncoding,
  type Encoding,
  Lam,
  type RedexPath,
  type Term,
  Var,
  Y,
} from '@lambda-lens/core';

import type { IrNode, PrimOp } from '../ir';
import { pathKey, type Provenance, type SourceSpan } from '../provenance';

export interface EncodeOptions {
  readonly encoding?: Encoding;
  /** Fixed-point combinator for IrFix. Y per docs/scope.md. */
  readonly fixedPoint?: Term;
}

export interface EncodeResult {
  readonly term: Term;
  readonly provenance: Provenance;
}

export function encode(ir: IrNode, options?: EncodeOptions): EncodeResult {
  const encoding = options?.encoding ?? churchEncoding;
  const fixedPoint = options?.fixedPoint ?? Y;
  const spans = new Map<string, SourceSpan>();

  const go = (node: IrNode, env: readonly string[], path: RedexPath): Term => {
    spans.set(pathKey(path), node.span);
    switch (node.kind) {
      case 'var': {
        const index = env.indexOf(node.name);
        if (index < 0) {
          throw new Error(`unbound variable ${node.name} reached the encoder`);
        }
        return Var(index);
      }
      case 'lam':
        return Lam(
          node.param,
          go(node.body, [node.param, ...env], [...path, 'body']),
        );
      case 'app':
        return App(
          go(node.fn, env, [...path, 'fn']),
          go(node.arg, env, [...path, 'arg']),
        );
      case 'bool':
        return encoding.booleans.fromBoolean(node.value);
      case 'int':
        return encoding.integers.fromInteger(node.value);
      case 'prim':
        return primTerm(node.op, encoding);
      case 'if':
        return App(
          encoding.booleans.IF,
          go(node.condition, env, [...path, 'fn', 'fn', 'arg']),
          go(node.consequent, env, [...path, 'fn', 'arg']),
          go(node.alternative, env, [...path, 'arg']),
        );
      case 'fix':
        return App(
          fixedPoint,
          Lam(
            node.name,
            go(node.body, [node.name, ...env], [...path, 'arg', 'body']),
          ),
        );
      case 'object': {
        // Path math assumes the church shape λs. s m₀ … m_{w−1}; another
        // fromMethods shape degrades object spans to the enclosing fallback.
        const width = node.properties.length;
        const preMethods = node.properties.map((property, slot) => {
          const preMethodPath: RedexPath = [
            ...path,
            'body',
            ...Array<'fn'>(width - 1 - slot).fill('fn'),
            'arg',
          ];
          if (property.method) return go(property.value, env, preMethodPath);
          spans.set(pathKey(preMethodPath), property.span);
          return encoding.objects.field(
            go(property.value, env, [...preMethodPath, 'body']),
          );
        });
        return encoding.objects.fromMethods(preMethods);
      }
      case 'invoke':
        return App(
          encoding.objects.invoke(node.index, node.width),
          go(node.object, env, [...path, 'arg']),
        );
      case 'while':
        return App(
          encoding.control.WHILE,
          go(node.condition, env, [...path, 'fn', 'fn', 'arg']),
          go(node.body, env, [...path, 'fn', 'arg']),
          go(node.state, env, [...path, 'arg']),
        );
      case 'get':
        throw new Error(
          'IrGet reached the encoder — resolveOperators must run first',
        );
    }
  };

  const term = go(ir, [], []);
  return { term, provenance: spans };
}

function primTerm(op: PrimOp, encoding: Encoding): Term {
  const { booleans, integers } = encoding;
  switch (op) {
    case 'add':
      return integers.ADD;
    case 'subtract':
      return integers.SUBTRACT;
    case 'multiply':
      return integers.MULTIPLY;
    case 'divide':
      return integers.DIVIDE;
    case 'modulo':
      return integers.MODULO;
    case 'exponent':
      return integers.EXPONENT;
    case 'negate':
      return integers.NEGATE;
    case 'lesser':
      return integers.LESSER;
    case 'lesser-or-equal':
      return integers.LESSER_OR_EQUAL;
    case 'greater':
      return integers.GREATER;
    case 'greater-or-equal':
      return integers.GREATER_OR_EQUAL;
    case 'equals':
      return integers.EQUALS;
    case 'not-equals':
      return integers.NOT_EQUALS;
    case 'boolean-equals':
      return booleans.EQUALS;
    case 'boolean-not-equals':
      return booleans.NOT_EQUALS;
    case 'and':
      return booleans.AND;
    case 'or':
      return booleans.OR;
    case 'not':
      return booleans.NOT;
    case 'integer-not':
      return integers.IS_ZERO;
    case 'integer-and':
      // λa b. IF (IS_ZERO a) a b — a && b answers a exactly when a is 0.
      return Lam(
        'a',
        'b',
        App(booleans.IF, App(integers.IS_ZERO, Var(1)), Var(1), Var(0)),
      );
    case 'integer-or':
      // λa b. IF (IS_ZERO a) b a — a || b answers a exactly when a is not 0.
      return Lam(
        'a',
        'b',
        App(booleans.IF, App(integers.IS_ZERO, Var(1)), Var(0), Var(1)),
      );
  }
}
