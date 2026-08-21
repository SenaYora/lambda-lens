import {
  churchEncoding,
  type Encoding,
  type ReductionTrace,
} from '@lambda-lens/core';

import type { EncodingSeed } from '../seeds';
import { blockCaptions } from './captions';
import { samePath, traceEvents } from './events';

export interface StepInterval {
  readonly from: number;
  readonly to: number;
}

export interface AlignmentSegment {
  readonly kind: 'step' | 'block';
  readonly wide: StepInterval;
  readonly narrow: StepInterval;
  readonly wideCaption: string | null;
  readonly narrowCaption: string | null;
}

export interface TraceAlignment {
  readonly segments: readonly AlignmentSegment[];
  readonly wideSteps: number;
  readonly narrowSteps: number;
  readonly exact: boolean;
}

export interface AlignInput {
  readonly trace: ReductionTrace;
  readonly seeds: readonly EncodingSeed[];
}

/**
 * Zips the two traces' event sequences into a monotone segment map. Both
 * transpilations share one IR, so user-level steps and top-level operator
 * blocks occur in the same order; if they ever do not, the remainder of
 * both traces is covered by one proportional segment and `exact` reports
 * the fallback — this function never throws.
 */
export function alignTraces(
  wide: AlignInput,
  narrow: AlignInput,
  encoding: Encoding = churchEncoding,
): TraceAlignment {
  const wideSteps = wide.trace.steps.length;
  const narrowSteps = narrow.trace.steps.length;
  const seedsMatch =
    wide.seeds.length === narrow.seeds.length &&
    wide.seeds.every((seed, i) => {
      const other = narrow.seeds[i];
      return other !== undefined && samePath(seed.path, other.path);
    });

  const segments: AlignmentSegment[] = [];
  let widePosition = 0;
  let narrowPosition = 0;
  let exact = seedsMatch;

  if (seedsMatch) {
    const wideEvents = traceEvents(wide.trace, wide.seeds);
    const narrowEvents = traceEvents(narrow.trace, narrow.seeds);
    const shared = Math.min(wideEvents.length, narrowEvents.length);
    let matched = 0;
    for (; matched < shared; matched++) {
      const wideEvent = wideEvents[matched];
      const narrowEvent = narrowEvents[matched];
      if (wideEvent === undefined || narrowEvent === undefined) break;
      if (wideEvent.kind === 'step' && narrowEvent.kind === 'step') {
        segments.push({
          kind: 'step',
          wide: { from: wideEvent.index, to: wideEvent.index + 1 },
          narrow: { from: narrowEvent.index, to: narrowEvent.index + 1 },
          wideCaption: null,
          narrowCaption: null,
        });
        widePosition = wideEvent.index + 1;
        narrowPosition = narrowEvent.index + 1;
        continue;
      }
      if (
        wideEvent.kind === 'block' &&
        narrowEvent.kind === 'block' &&
        wideEvent.seed === narrowEvent.seed
      ) {
        const wideSeed = wide.seeds[wideEvent.seed];
        const narrowSeed = narrow.seeds[narrowEvent.seed];
        if (wideSeed === undefined || narrowSeed === undefined) break;
        const captions = blockCaptions(
          { trace: wide.trace, seed: wideSeed, event: wideEvent },
          { trace: narrow.trace, seed: narrowSeed, event: narrowEvent },
          encoding,
        );
        segments.push({
          kind: 'block',
          wide: { from: wideEvent.from, to: wideEvent.to },
          narrow: { from: narrowEvent.from, to: narrowEvent.to },
          ...captions,
        });
        widePosition = wideEvent.to;
        narrowPosition = narrowEvent.to;
        continue;
      }
      exact = false;
      break;
    }

    if (exact && matched === shared) {
      const wideTruncated = wideEvents.length < narrowEvents.length;
      const narrowTruncated = narrowEvents.length < wideEvents.length;
      if (wideTruncated && wide.trace.outcome !== 'budget-exhausted') {
        exact = false;
      }
      if (narrowTruncated && narrow.trace.outcome !== 'budget-exhausted') {
        exact = false;
      }
      if (widePosition < wideSteps || narrowPosition < narrowSteps) {
        segments.push({
          kind: 'block',
          wide: { from: widePosition, to: wideSteps },
          narrow: { from: narrowPosition, to: narrowSteps },
          wideCaption: narrowTruncated
            ? 'compact mode exhausted its step budget before this point'
            : null,
          narrowCaption: wideTruncated
            ? 'normal mode exhausted its step budget before this point'
            : null,
        });
        widePosition = wideSteps;
        narrowPosition = narrowSteps;
      }
    }
  }

  if (widePosition < wideSteps || narrowPosition < narrowSteps) {
    segments.push({
      kind: 'block',
      wide: { from: widePosition, to: wideSteps },
      narrow: { from: narrowPosition, to: narrowSteps },
      wideCaption: null,
      narrowCaption: null,
    });
  }

  return { segments, wideSteps, narrowSteps, exact };
}

/**
 * Maps a playback position (0..steps inclusive — position n is the term
 * before step n, or the result) onto the other trace. Segment boundaries
 * map to boundaries; inside a block the mapping is proportional. Always
 * clamps, never throws.
 */
export function correspondingStep(
  alignment: TraceAlignment,
  from: 'wide' | 'narrow',
  position: number,
): number {
  const total = from === 'wide' ? alignment.wideSteps : alignment.narrowSteps;
  const otherTotal =
    from === 'wide' ? alignment.narrowSteps : alignment.wideSteps;
  const clamped = Math.max(0, Math.min(position, total));
  if (clamped >= total) return otherTotal;
  for (const segment of alignment.segments) {
    const own = from === 'wide' ? segment.wide : segment.narrow;
    const other = from === 'wide' ? segment.narrow : segment.wide;
    if (clamped < own.from || clamped >= own.to) continue;
    const span = own.to - own.from;
    const image =
      other.from +
      Math.round(((clamped - own.from) / span) * (other.to - other.from));
    return Math.max(0, Math.min(image, otherTotal));
  }
  return Math.min(clamped, otherTotal);
}
