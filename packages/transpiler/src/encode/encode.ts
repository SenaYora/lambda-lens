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

import type { IrNode, IrPrim } from '../ir';
import {
  booleanSeed,
  integerSeed,
  naturalSeed,
  type NotationSeed,
  operatorSeed,
} from '../notation/seeds';
import { pathKey, type Provenance, type SourceSpan } from '../provenance';

export interface EncodeOptions {
  readonly encoding?: Encoding;
  readonly fixedPoint?: Term;
}

export interface EncodeResult {
  readonly term: Term;
  readonly provenance: Provenance;
  readonly notation: readonly NotationSeed[];
}

export function encode(ir: IrNode, options?: EncodeOptions): EncodeResult {
  const encoding = options?.encoding ?? churchEncoding;
  const fixedPoint = options?.fixedPoint ?? Y;
  const spans = new Map<string, SourceSpan>();
  const notation: NotationSeed[] = [];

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
        notation.push(booleanSeed(path, node.value));
        return encoding.booleans.fromBoolean(node.value);
      case 'int':
        if (node.natural) {
          notation.push(naturalSeed(path, node.value));
          return encoding.naturals.fromNatural(node.value);
        }
        notation.push(integerSeed(path, node.value));
        return encoding.integers.fromInteger(node.value);
      case 'prim':
        notation.push(operatorSeed(path, node.op, node.natural));
        return primTerm(node, encoding);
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
  return { term, provenance: spans, notation };
}

function primTerm(node: IrPrim, encoding: Encoding): Term {
  const { booleans, integers, naturals } = encoding;
  const numbers = node.natural ? naturals : integers;
  switch (node.op) {
    case 'add':
      return numbers.ADD;
    case 'subtract':
      return integers.SUBTRACT;
    case 'multiply':
      return numbers.MULTIPLY;
    case 'divide':
      return numbers.DIVIDE;
    case 'modulo':
      return numbers.MODULO;
    case 'exponent':
      return numbers.EXPONENT;
    case 'negate':
      return integers.NEGATE;
    case 'lesser':
      return numbers.LESSER;
    case 'lesser-or-equal':
      return numbers.LESSER_OR_EQUAL;
    case 'greater':
      return numbers.GREATER;
    case 'greater-or-equal':
      return numbers.GREATER_OR_EQUAL;
    case 'equals':
      return numbers.EQUALS;
    case 'not-equals':
      return numbers.NOT_EQUALS;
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
      return numbers.IS_ZERO;
    case 'integer-and':
      return Lam(
        'a',
        'b',
        App(booleans.IF, App(numbers.IS_ZERO, Var(1)), Var(1), Var(0)),
      );
    case 'integer-or':
      return Lam(
        'a',
        'b',
        App(booleans.IF, App(numbers.IS_ZERO, Var(1)), Var(0), Var(1)),
      );
  }
}
