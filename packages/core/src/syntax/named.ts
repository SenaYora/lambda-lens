// Named surface syntax: names are variable identity here, so the engine
// never computes on this form. Convert at the boundary (convert.ts).

export interface NamedVar {
  readonly kind: 'var';
  readonly name: string;
}

export interface NamedLam {
  readonly kind: 'lam';
  readonly param: string;
  readonly body: NamedTerm;
}

export interface NamedApp {
  readonly kind: 'app';
  readonly fn: NamedTerm;
  readonly arg: NamedTerm;
}

export type NamedTerm = NamedVar | NamedLam | NamedApp;

export function NamedVar(name: string): NamedVar {
  return { kind: 'var', name };
}

/** `NamedLam('m', 'n', body)` builds λm. λn. body — extra params curry into nested lambdas, like the λm n. notation. */
export function NamedLam(
  ...paramsThenBody: [string, ...string[], NamedTerm]
): NamedLam {
  const body = paramsThenBody[paramsThenBody.length - 1] as NamedTerm;
  const [param, ...rest] = paramsThenBody.slice(0, -1) as [string, ...string[]];
  return {
    kind: 'lam',
    param,
    body: rest.reduceRight<NamedTerm>(
      (acc, p) => ({ kind: 'lam', param: p, body: acc }),
      body,
    ),
  };
}

/** `NamedApp(f, a, b)` builds (f a) b — extra arguments curry into left-nested applications. */
export function NamedApp(
  fn: NamedTerm,
  arg: NamedTerm,
  ...more: readonly NamedTerm[]
): NamedApp {
  return more.reduce<NamedApp>(
    (acc, next) => ({ kind: 'app', fn: acc, arg: next }),
    { kind: 'app', fn, arg },
  );
}
