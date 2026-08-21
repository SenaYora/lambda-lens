import { describe, expect, it } from 'vitest';

import { notationSlice } from '../../notation/notationSlice';
import { sourceSlice } from '../../source/sourceSlice';
import { selectTranspileResult } from '../../transpile/transpileSelectors';
import {
  selectCurrentGlyphs,
  selectCurrentStep,
  selectCurrentTerm,
  selectNotationTrace,
  selectStepCount,
  selectTrace,
} from '../runSelectors';
import { runSlice } from '../runSlice';

const stateFor = (text: string, stepIndex = 0, compact = false) => ({
  [notationSlice.reducerPath]: { compact },
  [runSlice.reducerPath]: { stepIndex },
  [sourceSlice.reducerPath]: { text },
});

const redex = '((x) => x)((y) => y)';

describe('selectTrace', () => {
  it('reduces the transpiled term to a trace', () => {
    const trace = selectTrace(stateFor(redex));

    expect(trace).not.toBeNull();
    expect(trace!.steps.length).toBeGreaterThan(0);
    expect(trace!.outcome).toBe('normal-form');
  });

  it('is null when the source does not transpile', () => {
    expect(selectTrace(stateFor('const ='))).toBeNull();
  });
});

describe('selectCurrentStep', () => {
  it('clamps the stored index to the trace length', () => {
    const count = selectStepCount(stateFor(redex));

    expect(selectCurrentStep(stateFor(redex, count + 10))).toBe(count);
  });
});

describe('selectCurrentTerm', () => {
  it('is the transpiled term at step zero', () => {
    const state = stateFor(redex);
    const result = selectTranspileResult(state);

    expect(result.ok).toBe(true);
    if (result.ok) expect(selectCurrentTerm(state)).toBe(result.term);
  });

  it('is the trace result at the final step', () => {
    const trace = selectTrace(stateFor(redex));
    const state = stateFor(redex, trace!.steps.length);

    expect(selectCurrentTerm(state)).toBe(trace!.result);
  });

  it('is null when the source does not transpile', () => {
    expect(selectCurrentTerm(stateFor('const ='))).toBeNull();
  });
});

describe('compact notation', () => {
  const arithmetic = '1 + 2;';

  it('steps through notation frames instead of raw steps', () => {
    const frames = selectNotationTrace(stateFor(arithmetic))!.frames;
    const compactCount = selectStepCount(stateFor(arithmetic, 0, true));

    expect(compactCount).toBe(frames.length - 1);
    expect(compactCount).toBeLessThan(selectStepCount(stateFor(arithmetic)));
  });

  it('serves the frame term and its glyph table', () => {
    const state = stateFor(arithmetic, 0, true);
    const trace = selectTrace(state)!;
    const count = selectStepCount(state);
    const last = stateFor(arithmetic, count, true);

    expect(selectCurrentGlyphs(state)!.size).toBe(3);
    expect(selectCurrentTerm(last)).toBe(trace.result);
    expect(selectCurrentGlyphs(last)!.get('')).toEqual({
      kind: 'natural',
      label: '3',
    });
  });

  it('serves no glyphs in full mode', () => {
    expect(selectCurrentGlyphs(stateFor(arithmetic))).toBeNull();
  });
});
