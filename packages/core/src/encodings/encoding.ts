import type { Term } from '../term';

export interface BooleanEncoding {
  readonly TRUE: Term;
  readonly FALSE: Term;
  readonly NOT: Term;
  readonly AND: Term;
  readonly OR: Term;
  readonly XOR: Term;
  readonly IF: Term;
  /** Builds the term for a host-language boolean. */
  fromBoolean(value: boolean): Term;
  /**
   * Display-time narrowing: recognize an already-reduced term as a boolean,
   * or return null. Never reduces — narrowing happens only when showing a
   * result, never during transpilation.
   */
  readBoolean(term: Term): boolean | null;
}

export interface NaturalEncoding {
  /** Builds the term for a host-language non-negative integer. */
  fromNatural(value: number): Term;
  readonly IS_ZERO: Term;
  readonly SUCCESSOR: Term;
  readonly PREDECESSOR: Term;
  readonly ADD: Term;
  readonly SUBTRACT: Term;
  readonly MULTIPLY: Term;
  readonly EXPONENT: Term;
  readonly LESSER_OR_EQUAL: Term;
  readonly EQUALS: Term;
  readonly LESSER: Term;
  readonly GREATER: Term;
  readonly GREATER_OR_EQUAL: Term;
  readonly NOT_EQUALS: Term;
  /** Display-time narrowing: recognize an already-reduced term as a natural, or null. */
  readNatural(term: Term): number | null;
}

export interface IntegerEncoding {
  /** Builds the term for a host-language integer, negatives included. */
  fromInteger(value: number): Term;
  readonly NEGATE: Term;
  readonly ABSOLUTE: Term;
  readonly IS_ZERO: Term;
  readonly IS_NEGATIVE: Term;
  readonly IS_POSITIVE: Term;
  readonly SUCCESSOR: Term;
  readonly PREDECESSOR: Term;
  readonly ADD: Term;
  readonly SUBTRACT: Term;
  readonly MULTIPLY: Term;
  /** Truncating: a negative exponent leaves the integers, so it answers 1. */
  readonly EXPONENT: Term;
  readonly LESSER_OR_EQUAL: Term;
  readonly EQUALS: Term;
  readonly LESSER: Term;
  readonly GREATER: Term;
  readonly GREATER_OR_EQUAL: Term;
  readonly NOT_EQUALS: Term;
  /** Display-time narrowing: recognize an already-reduced term as an integer, or null. */
  readInteger(term: Term): number | null;
}

export interface PairEncoding {
  readonly PAIR: Term;
  readonly FIRST: Term;
  readonly SECOND: Term;
  readonly PAIR_SHUFFLE: Term;
  /** Builds the pair VALUE directly (λs. s a b for Church) — no reduction steps spent. */
  fromPair(first: Term, second: Term): Term;
  /**
   * Display-time narrowing: recognize an already-reduced term as a pair.
   * Components come back as Terms, not values — nested narrowing (an
   * integer is a pair of naturals) composes recognizers at the display
   * layer.
   */
  readPair(term: Term): { readonly first: Term; readonly second: Term } | null;
}

/**
 * A complete encoding: one bundle per way of representing data as lambda
 * terms. Operators only understand data from the SAME encoding — a program
 * picks one bundle, and mixing bundles is invalid by construction. The
 * transpiler targets this interface and never imports a concrete encoding's
 * files directly.
 */
export interface Encoding {
  readonly name: string;
  readonly booleans: BooleanEncoding;
  readonly naturals: NaturalEncoding;
  readonly integers: IntegerEncoding;
  readonly pairs: PairEncoding;
}
