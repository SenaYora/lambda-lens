import { expect, test } from 'vitest';

import { reduce } from '../../../reduction';
import { alphaEquivalent, App, type Term } from '../../../term';
import { FALSE, fromBoolean, TRUE } from '../booleans';
import { APPEND, fromArray, LENGTH, NIL, readList } from '../lists';
import { fromNatural, readNatural } from '../numbers/naturals';
import {
  CHAR_EQUALS,
  fromChar,
  fromString,
  readChar,
  readString,
  STRING_EQUALS,
} from '../strings';

function normalForm(term: Term, maxSteps = 100000): Term {
  const trace = reduce(term, { maxSteps });
  expect(trace.outcome).toBe('normal-form');
  return trace.result;
}

function bits(pattern: string): Term {
  return fromArray([...pattern].map(bit => fromBoolean(bit === '1')));
}

test("fromChar('A') is the bit list for 65, most significant bit first", () => {
  expect(alphaEquivalent(fromChar('A'), bits('01000001'))).toBe(true);
});

test('readChar round-trips the whole 8-bit range boundaries', () => {
  for (const char of ['\0', 'A', 'z', 'ÿ']) {
    expect(readChar(fromChar(char))).toBe(char);
  }
});

test('fromChar rejects anything but a single 8-bit character', () => {
  expect(() => fromChar('')).toThrow(/8-bit/);
  expect(() => fromChar('ab')).toThrow(/8-bit/);
  expect(() => fromChar('λ')).toThrow(/8-bit/);
});

test('readChar rejects non-chars', () => {
  expect(readChar(TRUE)).toBeNull();
  // Seven bits is a list, but not a char.
  expect(readChar(bits('0100000'))).toBeNull();
  // Eight elements, but one is not a boolean.
  expect(
    readChar(fromArray([...Array(7).fill(FALSE), fromNatural(2)])),
  ).toBeNull();
});

test("fromString('') is NIL, and readString(NIL) is ''", () => {
  expect(alphaEquivalent(fromString(''), NIL)).toBe(true);
  expect(readString(NIL)).toBe('');
});

test('readString round-trips, and fromString rejects non-8-bit characters', () => {
  expect(readString(fromString('hi!'))).toBe('hi!');
  expect(() => fromString('λx')).toThrow(/8-bit/);
});

test('readString rejects non-strings', () => {
  expect(readString(TRUE)).toBeNull();
  // A list, but its element is a numeral, not a char.
  expect(readString(fromArray([fromNatural(3)]))).toBeNull();
});

// A string is a plain list, so the list operations already work on it.
test('APPEND concatenates and LENGTH counts chars — strings reuse the list operations', () => {
  const joined = normalForm(App(APPEND, fromString('fo'), fromString('o')));
  expect(readString(joined)).toBe('foo');
  expect(readNatural(normalForm(App(LENGTH, fromString('abc'))))).toBe(3);
});

test('CHAR_EQUALS compares bitwise — no Y combinator involved', () => {
  const same = normalForm(App(CHAR_EQUALS, fromChar('a'), fromChar('a')));
  expect(alphaEquivalent(same, TRUE)).toBe(true);
  const different = normalForm(App(CHAR_EQUALS, fromChar('a'), fromChar('b')));
  expect(alphaEquivalent(different, FALSE)).toBe(true);
});

test('STRING_EQUALS on equal strings is TRUE', () => {
  const equal = normalForm(
    App(STRING_EQUALS, fromString('hi'), fromString('hi')),
  );
  expect(alphaEquivalent(equal, TRUE)).toBe(true);
  const empty = normalForm(App(STRING_EQUALS, fromString(''), fromString('')));
  expect(alphaEquivalent(empty, TRUE)).toBe(true);
});

test('STRING_EQUALS distinguishes content and length', () => {
  const content = normalForm(
    App(STRING_EQUALS, fromString('hi'), fromString('ha')),
  );
  expect(alphaEquivalent(content, FALSE)).toBe(true);
  const shorter = normalForm(
    App(STRING_EQUALS, fromString('hi'), fromString('h')),
  );
  expect(alphaEquivalent(shorter, FALSE)).toBe(true);
});

// The IS_EMPTY guard selects FALSE before HEAD's Ω is ever reduced.
test('STRING_EQUALS against the empty string is FALSE, not divergence', () => {
  const longer = normalForm(
    App(STRING_EQUALS, fromString('a'), fromString('')),
  );
  expect(alphaEquivalent(longer, FALSE)).toBe(true);
});

// The NIL/FALSE/ZERO pun gains a fourth reading: the empty string.
test("readString(NIL) is '' and readList(fromString('')) is []", () => {
  expect(readString(fromNatural(0))).toBe('');
  expect(readList(fromString(''))).toEqual([]);
});
