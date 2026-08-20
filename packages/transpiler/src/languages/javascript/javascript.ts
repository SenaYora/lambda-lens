import { type Diagnostic, UnsupportedConstructError } from '../../diagnostics';
import { freeVariables, type IrNode, resolveOperators } from '../../ir';
import { desugarProgram } from './desugar';
import { parseJavaScript } from './parse';

export type JavaScriptToIrResult =
  | { readonly ok: true; readonly ir: IrNode }
  | { readonly ok: false; readonly error: Diagnostic };

export function javascriptToIr(source: string): JavaScriptToIrResult {
  const parsed = parseJavaScript(source);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  try {
    const ir = desugarProgram(parsed.program);
    const [unbound] = freeVariables(ir);
    if (unbound) {
      return {
        ok: false,
        error: {
          kind: 'unbound-identifier',
          name: unbound.name,
          span: unbound.span,
        },
      };
    }
    return { ok: true, ir: resolveOperators(ir) };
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
