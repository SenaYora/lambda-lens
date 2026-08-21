import type { Term } from '@lambda-lens/core';

import { type Diagnostic, UnsupportedConstructError } from '../../diagnostics';
import { encode, type EncodeOptions } from '../../encode';
import {
  freeVariables,
  type IrNode,
  resolveOperators,
  type ResolveOptions,
  type ValueKind,
} from '../../ir';
import type { Provenance } from '../../provenance';
import type { EncodingSeed } from '../../seeds';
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
      readonly seeds: readonly EncodingSeed[];
      readonly result: ValueKind | null;
    }
  | { readonly ok: false; readonly error: Diagnostic };

export interface TranspileOptions extends EncodeOptions {
  readonly narrow?: boolean;
}

export function javascriptToIr(
  source: string,
  options?: ResolveOptions,
): JavaScriptToIrResult {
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
    const resolved = resolveOperators(ir, options);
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
  options?: TranspileOptions,
): JavaScriptToTermResult {
  const resolved = javascriptToIr(source, { narrow: options?.narrow });
  if (!resolved.ok) return resolved;
  const { term, provenance, seeds } = encode(resolved.ir, options);
  return { ok: true, term, provenance, seeds, result: resolved.result };
}
