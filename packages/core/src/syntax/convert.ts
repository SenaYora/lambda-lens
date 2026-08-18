import type { Term } from '../term';
import { App, Lam, Var } from '../term';
import type { NamedTerm } from './named';
import { NamedApp, NamedLam, NamedVar } from './named';

// Conversions between named and de Bruijn form. `freeNames[0]` names the
// free variable closest to the term, i.e. index (enclosing binders) + 0.
// See docs/de-bruijn.md.

export interface UnboundVariable {
  readonly kind: 'unbound-variable';
  readonly name: string;
}

export interface UnboundIndex {
  readonly kind: 'unbound-index';
  readonly index: number;
}

export type ConversionResult<T, E> =
  | { readonly ok: true; readonly term: T }
  | { readonly ok: false; readonly error: E };

export function toDeBruijn(
  term: NamedTerm,
  freeNames: readonly string[] = [],
): ConversionResult<Term, UnboundVariable> {
  function go(
    t: NamedTerm,
    ctx: readonly string[],
  ): ConversionResult<Term, UnboundVariable> {
    switch (t.kind) {
      case 'var': {
        // indexOf finds the nearest binder first, so shadowing just works.
        const bound = ctx.indexOf(t.name);
        if (bound !== -1) return { ok: true, term: Var(bound) };
        const free = freeNames.indexOf(t.name);
        if (free !== -1) return { ok: true, term: Var(ctx.length + free) };
        return {
          ok: false,
          error: { kind: 'unbound-variable', name: t.name },
        };
      }
      case 'lam': {
        const body = go(t.body, [t.param, ...ctx]);
        if (!body.ok) return body;
        return { ok: true, term: Lam(t.param, body.term) };
      }
      case 'app': {
        const fn = go(t.fn, ctx);
        if (!fn.ok) return fn;
        const arg = go(t.arg, ctx);
        if (!arg.ok) return arg;
        return { ok: true, term: App(fn.term, arg.term) };
      }
    }
  }
  return go(term, []);
}

export function toNamed(
  term: Term,
  freeNames: readonly string[] = [],
): ConversionResult<NamedTerm, UnboundIndex> {
  function go(
    t: Term,
    ctx: readonly string[],
  ): ConversionResult<NamedTerm, UnboundIndex> {
    switch (t.kind) {
      case 'var': {
        const bound = ctx[t.index];
        if (bound !== undefined) return { ok: true, term: NamedVar(bound) };
        const free = freeNames[t.index - ctx.length];
        if (free !== undefined) return { ok: true, term: NamedVar(free) };
        return {
          ok: false,
          error: { kind: 'unbound-index', index: t.index },
        };
      }
      case 'lam': {
        // Reusing the hint as-is could capture: in λ. λ. 1 with both hints
        // x, the body refers to the OUTER x. Rename only on real collisions
        // so plain shadowing (λ. λ. 0) keeps its hint.
        const param = freshen(t.hint, referencedOuterNames(t.body, ctx));
        const body = go(t.body, [param, ...ctx]);
        if (!body.ok) return body;
        return { ok: true, term: NamedLam(param, body.term) };
      }
      case 'app': {
        const fn = go(t.fn, ctx);
        if (!fn.ok) return fn;
        const arg = go(t.arg, ctx);
        if (!arg.ok) return arg;
        return { ok: true, term: NamedApp(fn.term, arg.term) };
      }
    }
  }

  // Names `body` references from outside its own binder. `depth` counts
  // lambdas entered inside body: index === depth is the binder being named,
  // anything past it reaches into ctx or freeNames.
  function referencedOuterNames(
    body: Term,
    ctx: readonly string[],
  ): ReadonlySet<string> {
    const referenced = new Set<string>();
    function walk(t: Term, depth: number): void {
      switch (t.kind) {
        case 'var': {
          const outer = t.index - depth - 1;
          if (outer >= 0) {
            const name = ctx[outer] ?? freeNames[outer - ctx.length];
            if (name !== undefined) referenced.add(name);
          }
          return;
        }
        case 'lam':
          walk(t.body, depth + 1);
          return;
        case 'app':
          walk(t.fn, depth);
          walk(t.arg, depth);
          return;
      }
    }
    walk(body, 0);
    return referenced;
  }

  function freshen(hint: string, taken: ReadonlySet<string>): string {
    let candidate = hint === '' ? 'x' : hint;
    while (taken.has(candidate)) candidate += "'";
    return candidate;
  }

  return go(term, []);
}
