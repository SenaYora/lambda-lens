import type { Term } from '@lambda-lens/core';

import { type Diagnostic, UnsupportedConstructError } from '../../diagnostics';
import { encode, type EncodeOptions } from '../../encode';
import {
  freeVariables,
  type IrNode,
  resolveOperators,
  type ValueKind,
} from '../../ir';
import type { NotationSeed } from '../../notation';
import type { Provenance } from '../../provenance';
import { desugarProgram } from './desugar';
import { parseJavaScript } from './parse';

export type JavaScriptToIrResult =
  | {
      readonly ok: true;
      readonly ir: IrNode;
      readonly result: ValueKind | null;
    }
  | { readonly ok: false; readonly error: Diagnostic };

export type JavaScriptToTermResult =
  | {
      readonly ok: true;
      readonly term: Term;
      readonly provenance: Provenance;
      readonly notation: readonly NotationSeed[];
      readonly result: ValueKind | null;
    }
  | { readonly ok: false; readonly error: Diagnostic };

export function javascriptToIr(source: string): JavaScriptToIrResult {
  const parsed = parseJavaScript(source);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  try {
    const ir = desugarProgram(parsed.program);
    const [unbound] = freeVariables(ir);
    if (unbound) {
      if (unbound.name === 'this') {
        return {
          ok: false,
          error: {
            kind: 'unsupported-construct',
            construct: 'this outside a method',
            span: unbound.span,
          },
        };
      }
      return {
        ok: false,
        error: {
          kind: 'unbound-identifier',
          name: unbound.name,
          span: unbound.span,
        },
      };
    }
    const resolved = resolveOperators(ir);
    return { ok: true, ir: resolved.ir, result: resolved.result };
  } catch (error) {
    if (error instanceof UnsupportedConstructError) {
      return {
        ok: false,
        error: {
          kind: 'unsupported-construct',
          construct: error.construct,
          span: error.span,
        },
      };
    }
    throw error;
  }
}

export function javascriptToTerm(
  source: string,
  options?: EncodeOptions,
): JavaScriptToTermResult {
  const resolved = javascriptToIr(source);
  if (!resolved.ok) return resolved;
  const { term, provenance, notation } = encode(resolved.ir, options);
  return { ok: true, term, provenance, notation, result: resolved.result };
}
