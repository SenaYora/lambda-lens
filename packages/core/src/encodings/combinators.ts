import { App, Lam, type Term, Var } from '../term';

/** λx. x — identity term. */
export const IDENTITY: Term = Lam('x', Var(0));

/** ω = λx. x x — applies its argument to itself. */
export const SELF_APPLICATION: Term = Lam('x', App(Var(0), Var(0)));

/** Ω = ω ω — the canonical diverging term: it beta-reduces to itself forever. */
export const OMEGA: Term = App(SELF_APPLICATION, SELF_APPLICATION);

/**
 * Y = λf. (λx. f (x x)) (λx. f (x x)) — the fixed-point combinator.
 * Y g unfolds to g (g (g …)) without ever terminating, which is how
 * recursion is encoded in the untyped calculus.
 */
export const Y: Term = Lam(
  'f',
  App(
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
  ),
);

/**
 * Θ = A A with A = λx. λy. y (x x y) — Turing's fixed-point combinator.
 * Unlike Y, the fixed-point equation holds by literal reduction:
 * Θ g →β* g (Θ g), with the whole term Θ g reappearing inside.
 */
export const THETA = App(
  Lam('x', 'y', App(Var(0), App(Var(1), Var(1), Var(0)))),
  Lam('x', 'y', App(Var(0), App(Var(1), Var(1), Var(0)))),
);
