import type { Term } from '../term';
import { App, Lam } from '../term';
import type { RedexPath } from './path';
import type { Strategy } from './strategy';
import { substitute } from './substitution';

export interface InvalidPath {
  readonly kind: 'invalid-path';
  readonly path: RedexPath;
}

export interface NotARedex {
  readonly kind: 'not-a-redex';
  readonly path: RedexPath;
}

export type ApplyBetaError = InvalidPath | NotARedex;

export type ApplyBetaResult =
  | { readonly ok: true; readonly term: Term }
  | { readonly ok: false; readonly error: ApplyBetaError };

export interface ReductionStep {
  readonly before: Term;
  readonly redex: RedexPath;
  readonly after: Term;
}

/** Contract the redex at `path`, rebuilding the spine above it immutably. */
export function applyBetaAt(term: Term, path: RedexPath): ApplyBetaResult {
  function go(t: Term, i: number): ApplyBetaResult {
    const segment = path[i];
    if (segment === undefined) {
      if (t.kind !== 'app' || t.fn.kind !== 'lam') {
        return { ok: false, error: { kind: 'not-a-redex', path } };
      }
      return { ok: true, term: substitute(t.fn.body, t.arg) };
    }
    switch (segment) {
      case 'body': {
        if (t.kind !== 'lam') {
          return { ok: false, error: { kind: 'invalid-path', path } };
        }
        const body = go(t.body, i + 1);
        return body.ok ? { ok: true, term: Lam(t.hint, body.term) } : body;
      }
      case 'fn': {
        if (t.kind !== 'app') {
          return { ok: false, error: { kind: 'invalid-path', path } };
        }
        const fn = go(t.fn, i + 1);
        return fn.ok ? { ok: true, term: App(fn.term, t.arg) } : fn;
      }
      case 'arg': {
        if (t.kind !== 'app') {
          return { ok: false, error: { kind: 'invalid-path', path } };
        }
        const arg = go(t.arg, i + 1);
        return arg.ok ? { ok: true, term: App(t.fn, arg.term) } : arg;
      }
    }
  }
  return go(term, 0);
}

/** One step under `strategy`, or null when it finds no redex (normal form). */
export function stepOnce(term: Term, strategy: Strategy): ReductionStep | null {
  const redex = strategy.findRedex(term);
  if (redex === null) return null;
  const applied = applyBetaAt(term, redex);
  if (!applied.ok) {
    // A strategy pointing at a non-redex is a defect, not a reachable
    // outcome — so this throws instead of returning a result.
    throw new Error(
      `strategy '${strategy.name}' returned a path to a non-redex: [${redex.join(', ')}]`,
    );
  }
  return { before: term, redex, after: applied.term };
}
