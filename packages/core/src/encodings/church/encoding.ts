import type {
  BooleanEncoding,
  ControlEncoding,
  Encoding,
  IntegerEncoding,
  ListEncoding,
  NaturalEncoding,
  ObjectEncoding,
  PairEncoding,
  StringEncoding,
} from '../encoding';
import {
  AND,
  EQUALS,
  FALSE,
  fromBoolean,
  IF,
  NOT,
  NOT_EQUALS,
  OR,
  readBoolean,
  TRUE,
  XOR,
} from './booleans';
import { WHILE } from './control';
import {
  APPEND,
  CONS,
  FILTER,
  FOLD,
  fromArray,
  HEAD,
  IS_EMPTY,
  LENGTH,
  MAP,
  NIL,
  readList,
  TAIL,
} from './lists';
import { integers, naturals } from './numbers';
import {
  field,
  fromMethods,
  invoke,
  readObject,
  selector,
  update,
} from './objects';
import { FIRST, fromPair, PAIR, PAIR_SHUFFLE, readPair, SECOND } from './pairs';
import {
  CHAR_EQUALS,
  fromChar,
  fromString,
  readChar,
  readString,
  STRING_EQUALS,
} from './strings';

const churchBooleans: BooleanEncoding = {
  TRUE,
  FALSE,
  NOT,
  AND,
  OR,
  XOR,
  IF,
  EQUALS,
  NOT_EQUALS,
  fromBoolean,
  readBoolean,
};

const churchNaturals: NaturalEncoding = naturals;

const churchIntegers: IntegerEncoding = integers;

const churchLists: ListEncoding = {
  NIL,
  CONS,
  IS_EMPTY,
  HEAD,
  TAIL,
  LENGTH,
  APPEND,
  MAP,
  FILTER,
  FOLD,
  fromArray,
  readList,
};

const churchPairs: PairEncoding = {
  PAIR,
  FIRST,
  SECOND,
  PAIR_SHUFFLE,
  fromPair,
  readPair,
};

const churchStrings: StringEncoding = {
  CHAR_EQUALS,
  STRING_EQUALS,
  fromChar,
  fromString,
  readChar,
  readString,
};

const churchControl: ControlEncoding = {
  WHILE,
};

const churchObjects: ObjectEncoding = {
  selector,
  field,
  fromMethods,
  invoke,
  update,
  readObject,
};

export const churchEncoding: Encoding = {
  name: 'church',
  booleans: churchBooleans,
  naturals: churchNaturals,
  integers: churchIntegers,
  pairs: churchPairs,
  lists: churchLists,
  strings: churchStrings,
  objects: churchObjects,
  control: churchControl,
};
