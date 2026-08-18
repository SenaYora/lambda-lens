// Untyped lambda calculus with de Bruijn indices: a variable carries no
// name, only the distance to its binder. See docs/de-bruijn.md.

export interface Var {
  readonly kind: 'var';
  /** Distance to the binder: 0 is the innermost enclosing lambda. */
  readonly index: number;
}

export interface Lam {
  readonly kind: 'lam';
  /** Display hint for the bound variable. Metadata only, never identity. */
  readonly hint: string;
  readonly body: Term;
}

export interface App {
  readonly kind: 'app';
  readonly fn: Term;
  readonly arg: Term;
}

export type Term = Var | Lam | App;

export function Var(index: number): Var {
  return { kind: 'var', index };
}

/** `Lam('m', 'n', body)` builds λm. λn. body — extra hints curry into nested lambdas, like the λm n. notation. */
export function Lam(...hintsThenBody: [string, ...string[], Term]): Lam {
  const body = hintsThenBody[hintsThenBody.length - 1] as Term;
  const [hint, ...rest] = hintsThenBody.slice(0, -1) as [string, ...string[]];
  return {
    kind: 'lam',
    hint,
    body: rest.reduceRight(
      (acc, h) => ({ kind: 'lam', hint: h, body: acc }),
      body,
    ),
  };
}

/** `App(f, a, b)` builds (f a) b — extra arguments curry into left-nested applications. */
export function App(fn: Term, arg: Term, ...more: readonly Term[]): App {
  return more.reduce<App>(
    (acc, next) => ({ kind: 'app', fn: acc, arg: next }),
    {
      kind: 'app',
      fn,
      arg,
    },
  );
}

/** Structural equality ignoring hints — with de Bruijn indices, that is alpha-equivalence. */
export function alphaEquivalent(a: Term, b: Term): boolean {
  switch (a.kind) {
    case 'var':
      return b.kind === 'var' && a.index === b.index;
    case 'lam':
      return b.kind === 'lam' && alphaEquivalent(a.body, b.body);
    case 'app':
      return (
        b.kind === 'app' &&
        alphaEquivalent(a.fn, b.fn) &&
        alphaEquivalent(a.arg, b.arg)
      );
  }
}
