import { alphaEquivalent, App, Lam, type Term, Var } from '../../term';

/** TRUE = λa b. a — selects the first of its two arguments. */
export const TRUE: Term = Lam('a', Lam('b', Var(1)));

/** FALSE = λa b. b — selects the second of its two arguments. Same term as Church zero. */
export const FALSE: Term = Lam('a', Lam('b', Var(0)));

/** NOT = λx a b. x b a — hands the boolean its two arguments swapped. */
export const NOT: Term = Lam('x', 'a', 'b', App(Var(2), Var(0), Var(1)));

/** AND = λa b. a b FALSE — if a, then b, else FALSE. */
export const AND: Term = Lam('a', 'b', App(Var(1), Var(0), FALSE));

/** OR = λa b. a TRUE b — if a, then TRUE, else b. */
export const OR: Term = Lam('a', 'b', App(Var(1), TRUE, Var(0)));

/** XOR = λa b. a (NOT b) b — if a, then not-b, else b. */
export const XOR: Term = Lam('a', 'b', App(Var(1), App(NOT, Var(0)), Var(0)));

/**
 * IF = λcond then else. cond then else — the condition does the selecting;
 * IF just hands it the branches. "else if" is just another IF passed as the
 * else term: IF c1 a (IF c2 b c) tries c1, then c2, then falls back to c.
 */
export const IF: Term = Lam(
  'cond',
  'then',
  'else',
  App(Var(2), Var(1), Var(0)),
);

/** EQUALS = λa b. a b (NOT b) — if a, then b; else not-b */
export const EQUALS: Term = Lam(
  'a',
  'b',
  App(Var(1), Var(0), App(NOT, Var(0))),
);

/** NOT_EQUALS = λa b. a (NOT b) b — exact same behavior as XOR for booleans */
export const NOT_EQUALS: Term = XOR;

/** Builds the term for a host-language boolean. */
export function fromBoolean(value: boolean): Term {
  return value ? TRUE : FALSE;
}

/**
 * Display-time narrowing: recognize an already-reduced term as a Church
 * boolean, or null. Purely structural — it never reduces.
 *
 * Honest ambiguity: FALSE and ZERO are the same term (λa. λb. b ≡
 * λf. λx. x), so readBoolean(ZERO) is false and readNatural(FALSE) is 0.
 * Readback reports shape; choosing which reading to show is the display
 * layer's decision.
 */
export function readBoolean(term: Term): boolean | null {
  if (alphaEquivalent(term, TRUE)) return true;
  if (alphaEquivalent(term, FALSE)) return false;
  return null;
}
