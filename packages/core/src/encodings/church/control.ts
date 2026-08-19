import { App, Lam, type Term, Var } from '../../term';
import { Y } from '../combinators';

/**
 * WHILE = Y (λself cond body state. (cond state) (self cond body (body state)) state)
 *
 * A `for` loop is the same term with the counter carried in `state`.
 */
export const WHILE: Term = App(
  Y,
  Lam(
    'self',
    'cond',
    'body',
    'state',
    App(
      App(Var(2), Var(0)),
      App(Var(3), Var(2), Var(1), App(Var(1), Var(0))),
      Var(0),
    ),
  ),
);
