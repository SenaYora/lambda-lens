import { App, Lam, type Term, Var } from '../../term';

/** Builds the Church numeral for n: λf. λx. f (f … (f x)) — n applications of f. */
export function INTEGER(n: number): Term {
  let body: Term = Var(0);
  for (let i = 0; i < n; i++) body = App(Var(1), body);
  return Lam('f', Lam('x', body));
}

export const ZERO = INTEGER(0);
export const ONE = INTEGER(1);
export const TWO = INTEGER(2);
export const THREE = INTEGER(3);
export const FOUR = INTEGER(4);
export const FIVE = INTEGER(5);
export const SIX = INTEGER(6);
export const SEVEN = INTEGER(7);
export const EIGHT = INTEGER(8);
export const NINE = INTEGER(9);

/** SUCCESSOR = λn f x. f (n f x) — applies f once more than n does. */
export const SUCCESSOR: Term = Lam(
  'n',
  'f',
  'x',
  App(Var(1), App(Var(2), Var(1), Var(0))),
);

/** ADD = λm n f x. m f (n f x) — applies f n times, then m more times. */
export const ADD = Lam(
  'm',
  'n',
  'f',
  'x',
  App(Var(3), Var(1), App(Var(2), Var(1), Var(0))),
);
