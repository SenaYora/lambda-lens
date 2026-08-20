import type { Term } from '../term';

export interface BooleanEncoding {
  readonly TRUE: Term;
  readonly FALSE: Term;
  readonly NOT: Term;
  readonly AND: Term;
  readonly OR: Term;
  readonly XOR: Term;
  readonly IF: Term;
  readonly EQUALS: Term;
  readonly NOT_EQUALS: Term;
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
  readonly DIVIDE: Term;
  readonly MODULO: Term;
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
  readonly EXPONENT: Term;
  readonly DIVIDE: Term;
  readonly MODULO: Term;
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

export interface ObjectEncoding {
  /** λm₀ … m_{w−1}. mᵢ — the width-w selector for slot i. */
  selector(index: number, width: number): Term;
  /** Wraps a plain value as the pre-method λ_. v that ignores self. */
  field(value: Term): Term;
  /** Builds the object VALUE directly (λs. s m₀ … m_{w−1} for Church) — no reduction steps spent. */
  fromMethods(preMethods: readonly Term[]): Term;
  /** λo. o selᵢ o — extract slot i and pass the object to it as self. */
  invoke(index: number, width: number): Term;
  /** λo m s. s (o sel₀) … m … (o sel_{w−1}) — functional slot replacement with late binding. */
  update(index: number, width: number): Term;
  /**
   * Display-time narrowing: recognize an already-reduced term as an
   * object. Pre-methods come back as Terms, self binder still on —
   * nested narrowing composes at the display layer.
   */
  readObject(term: Term): readonly Term[] | null;
}

export interface ListEncoding {
  readonly NIL: Term;
  readonly CONS: Term;
  readonly IS_EMPTY: Term;
  readonly HEAD: Term;
  readonly TAIL: Term;
  readonly LENGTH: Term;
  readonly APPEND: Term;
  readonly MAP: Term;
  readonly FILTER: Term;
  readonly FOLD: Term;
  /** Builds the list VALUE directly (λc n. c a₀ (c a₁ … n) for Church) — no reduction steps spent. */
  fromArray(items: readonly Term[]): Term;
  /**
   * Display-time narrowing: recognize an already-reduced term as a list.
   * Elements come back as Terms, not values — nested narrowing (a list
   * of numerals) composes recognizers at the display layer.
   */
  readList(term: Term): readonly Term[] | null;
}

export interface StringEncoding {
  readonly CHAR_EQUALS: Term;
  readonly STRING_EQUALS: Term;
  /** Builds the term for a single 8-bit character. */
  fromChar(char: string): Term;
  /** Builds the string VALUE directly — no reduction steps spent. */
  fromString(value: string): Term;
  /** Display-time narrowing: recognize an already-reduced term as an 8-bit char, or null. */
  readChar(term: Term): string | null;
  /**
   * Display-time narrowing: recognize an already-reduced term as a string,
   * or null. Chars come back decoded — a string is a list whose every
   * element narrows to a char.
   */
  readString(term: Term): string | null;
}

export interface ControlEncoding {
  /** WHILE cond body state — cond: state→bool, body: state→state. */
  readonly WHILE: Term;
}

export interface Encoding {
  readonly name: string;
  readonly booleans: BooleanEncoding;
  readonly naturals: NaturalEncoding;
  readonly integers: IntegerEncoding;
  readonly pairs: PairEncoding;
  readonly lists: ListEncoding;
  readonly strings: StringEncoding;
  readonly objects: ObjectEncoding;
  readonly control: ControlEncoding;
}
