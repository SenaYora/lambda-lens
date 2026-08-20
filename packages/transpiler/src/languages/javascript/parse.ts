import { parse, type Program } from 'acorn';

import type { ParseError } from '../../diagnostics';

export type ParseResult =
  | { readonly ok: true; readonly program: Program }
  | { readonly ok: false; readonly error: ParseError };

export function parseJavaScript(source: string): ParseResult {
  try {
    const program = parse(source, { ecmaVersion: 2022, sourceType: 'script' });
    return { ok: true, program };
  } catch (error) {
    if (
      error instanceof SyntaxError &&
      'pos' in error &&
      typeof error.pos === 'number'
    ) {
      const start = Math.min(error.pos, source.length);
      return {
        ok: false,
        error: {
          kind: 'parse-error',
          message: error.message,
          span: { start, end: Math.min(start + 1, source.length) },
        },
      };
    }
    throw error;
  }
}
