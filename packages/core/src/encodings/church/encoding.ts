import type {
  BooleanEncoding,
  Encoding,
  IntegerEncoding,
  NaturalEncoding,
  PairEncoding,
} from '../encoding';
import {
  AND,
  FALSE,
  fromBoolean,
  IF,
  NOT,
  OR,
  readBoolean,
  TRUE,
  XOR,
} from './booleans';
import { integers, naturals } from './numbers';
import { FIRST, fromPair, PAIR, PAIR_SHUFFLE, readPair, SECOND } from './pairs';

const churchBooleans: BooleanEncoding = {
  TRUE,
  FALSE,
  NOT,
  AND,
  OR,
  XOR,
  IF,
  fromBoolean,
  readBoolean,
};

// The naturals module exports exactly the interface members (the digit
// constants ride along but the annotation narrows them away), so the
// namespace itself is the bundle — and the conformance check.
const churchNaturals: NaturalEncoding = naturals;

// NORMALIZE rides along outside the interface: canonicity is specific to
// the difference representation, so other integer encodings owe no no-op.
const churchIntegers: IntegerEncoding = integers;

const churchPairs: PairEncoding = {
  PAIR,
  FIRST,
  SECOND,
  PAIR_SHUFFLE,
  fromPair,
  readPair,
};

export const churchEncoding: Encoding = {
  name: 'church',
  booleans: churchBooleans,
  naturals: churchNaturals,
  integers: churchIntegers,
  pairs: churchPairs,
};
