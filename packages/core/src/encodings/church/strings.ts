import { App, Lam, type Term, Var } from '../../term';
import { AND, EQUALS, fromBoolean, NOT, readBoolean, TRUE } from './booleans';
import { fromArray, HEAD, IS_EMPTY, readList, TAIL } from './lists';

// A char is the Church list of its 8 bits, most significant first — 'A'
// (65, 01000001) is [F,T,F,F,F,F,F,T] — following Tromp's binary lambda
// calculus convention. A string is the Church list of its chars. Both are
// plain lists, so APPEND concatenates, LENGTH counts chars, MAP transforms
// them: only construction, readback and equality are string-specific.

/**
 * CHAR_EQUALS = λc d. c (λbit rec m. AND (EQUALS bit (HEAD m)) (rec (TAIL m))) (λ_. TRUE) d
 * — fold c into a matcher that walks d: each step compares one bit of c
 * against the head of what remains of d, then hands the tail to the folded
 * rest.
 */
export const CHAR_EQUALS: Term = Lam(
  'c',
  'd',
  App(
    Var(1),
    Lam(
      'bit',
      'rec',
      'm',
      App(
        AND,
        App(EQUALS, Var(2), App(HEAD, Var(0))),
        App(Var(1), App(TAIL, Var(0))),
      ),
    ),
    Lam('_', TRUE),
    Var(0),
  ),
);

/**
 * STRING_EQUALS = λs t. s (λc rec m. AND (NOT (IS_EMPTY m)) (AND (CHAR_EQUALS c (HEAD m)) (rec (TAIL m)))) IS_EMPTY t
 * — the same fold-into-a-matcher trick as CHAR_EQUALS, but strings vary in
 * length, so each step first checks m has a char left, and the base case is
 * IS_EMPTY itself: equal strings run out together. The guard also protects
 * HEAD's Ω — when m is empty, AND selects FALSE and normal order discards
 * the HEAD without reducing it.
 */
export const STRING_EQUALS: Term = Lam(
  's',
  't',
  App(
    Var(1),
    Lam(
      'c',
      'rec',
      'm',
      App(
        AND,
        App(NOT, App(IS_EMPTY, Var(0))),
        App(
          AND,
          App(CHAR_EQUALS, Var(2), App(HEAD, Var(0))),
          App(Var(1), App(TAIL, Var(0))),
        ),
      ),
    ),
    IS_EMPTY,
    Var(0),
  ),
);

/** Builds the bit list for a single character with code 0–255, MSB first. */
export function fromChar(char: string): Term {
  const code = char.length === 1 ? char.charCodeAt(0) : NaN;
  if (!(code >= 0 && code <= 0xff)) {
    throw new Error(
      `fromChar(${JSON.stringify(char)}): expected a single 8-bit character`,
    );
  }
  const bits: Term[] = [];
  for (let i = 7; i >= 0; i--) {
    bits.push(fromBoolean(((code >> i) & 1) === 1));
  }
  return fromArray(bits);
}

/** Builds the string VALUE directly — a list of char values, no reduction steps spent. */
export function fromString(value: string): Term {
  return fromArray(Array.from(value, fromChar));
}

/**
 * Display-time narrowing: recognize an already-reduced term as an 8-bit
 * char, or null. Purely structural — a list of exactly 8 booleans, read
 * MSB first.
 *
 * Every char is also a valid readList result (its bits), as NIL is also
 * FALSE and ZERO — readback reports shape; choosing which reading to show
 * is the display layer's decision.
 */
export function readChar(term: Term): string | null {
  const bits = readList(term);
  if (bits === null || bits.length !== 8) return null;
  let code = 0;
  for (const bit of bits) {
    const value = readBoolean(bit);
    if (value === null) return null;
    code = (code << 1) | (value ? 1 : 0);
  }
  return String.fromCharCode(code);
}

/**
 * Display-time narrowing: recognize an already-reduced term as a string —
 * a list whose every element is a char — or null. NIL, FALSE, ZERO and the
 * empty string are all the same term, so readString(NIL) is "".
 */
export function readString(term: Term): string | null {
  const chars = readList(term);
  if (chars === null) return null;
  let result = '';
  for (const char of chars) {
    const read = readChar(char);
    if (read === null) return null;
    result += read;
  }
  return result;
}
