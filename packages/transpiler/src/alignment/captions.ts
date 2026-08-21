import {
  churchEncoding,
  type Encoding,
  type ReductionTrace,
  type Term,
  termAt,
} from '@lambda-lens/core';

import type { PrimOp } from '../ir';
import type { EncodingSeed } from '../seeds';
import type { TraceEvent } from './events';

type BlockEvent = Extract<TraceEvent, { kind: 'block' }>;

const WIDTH_INDEPENDENT: ReadonlySet<PrimOp> = new Set([
  'and',
  'or',
  'not',
  'boolean-equals',
  'boolean-not-equals',
]);

function operatorWord(op: PrimOp): string {
  switch (op) {
    case 'add':
      return 'addition';
    case 'subtract':
      return 'subtraction';
    case 'multiply':
      return 'multiplication';
    case 'divide':
      return 'division';
    case 'modulo':
      return 'remainder';
    case 'exponent':
      return 'exponentiation';
    case 'negate':
      return 'negation';
    case 'lesser':
    case 'lesser-or-equal':
    case 'greater':
    case 'greater-or-equal':
      return 'comparison';
    case 'equals':
    case 'not-equals':
      return 'equality';
    case 'boolean-equals':
    case 'boolean-not-equals':
      return 'boolean equality';
    case 'and':
    case 'or':
    case 'not':
      return 'boolean logic';
    case 'integer-and':
    case 'integer-or':
    case 'integer-not':
      return 'truthiness';
  }
}

function settledValue(
  trace: ReductionTrace,
  event: BlockEvent,
  seed: EncodingSeed,
  encoding: Encoding,
): string | null {
  if (event.root === null || seed.result === undefined) return null;
  const term =
    trace.steps[event.to]?.before ??
    (event.to === trace.steps.length ? trace.result : null);
  if (term === null) return null;
  const settled = termAt(term, event.root);
  if (settled === null) return null;
  const value = readByKind(settled, seed.result, encoding);
  return value === null ? null : String(value);
}

function readByKind(
  term: Term,
  kind: 'natural' | 'integer' | 'boolean',
  encoding: Encoding,
): number | boolean | null {
  switch (kind) {
    case 'natural':
      return encoding.naturals.readNatural(term);
    case 'integer':
      return encoding.integers.readInteger(term);
    case 'boolean':
      return encoding.booleans.readBoolean(term);
  }
}

export interface BlockCaptionInput {
  readonly trace: ReductionTrace;
  readonly seed: EncodingSeed;
  readonly event: BlockEvent;
}

export function blockCaptions(
  wide: BlockCaptionInput,
  narrow: BlockCaptionInput,
  encoding: Encoding = churchEncoding,
): { wideCaption: string; narrowCaption: string } {
  const label = narrow.seed.label;
  const op = narrow.seed.op;
  const wideCount = wide.event.to - wide.event.from;
  const narrowCount = narrow.event.to - narrow.event.from;
  const word = op === undefined ? label : operatorWord(op);

  let wideCaption: string;
  let narrowCaption: string;
  if (op !== undefined && WIDTH_INDEPENDENT.has(op)) {
    wideCaption = `${wideCount} steps inside ${label}`;
    narrowCaption = `${narrowCount} steps inside ${label}`;
  } else if (narrow.seed.natural && !wide.seed.natural) {
    narrowCaption = `${narrowCount} steps inside ${label} — natural ${word} here; integer ${word} in normal mode (${wideCount} steps)`;
    wideCaption = `${wideCount} steps inside ${label} — integer ${word}; compact mode narrows this to natural ${word} (${narrowCount} steps)`;
  } else {
    wideCaption = `${wideCount} steps inside ${label} — integer ${word} in both modes`;
    narrowCaption = `${narrowCount} steps inside ${label} — integer ${word} in both modes`;
  }

  const wideSettled = settledValue(wide.trace, wide.event, wide.seed, encoding);
  const narrowSettled = settledValue(
    narrow.trace,
    narrow.event,
    narrow.seed,
    encoding,
  );
  if (wideSettled !== null) wideCaption += ` — settles to ${wideSettled}`;
  if (narrowSettled !== null) narrowCaption += ` — settles to ${narrowSettled}`;
  return { wideCaption, narrowCaption };
}
