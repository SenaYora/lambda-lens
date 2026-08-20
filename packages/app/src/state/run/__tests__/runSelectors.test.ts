import { describe, expect, it } from 'vitest';

import { sourceSlice } from '../../source/sourceSlice';
import { selectTranspileResult } from '../../transpile/transpileSelectors';
import {
  selectCurrentStep,
  selectCurrentTerm,
  selectStepCount,
  selectTrace,
} from '../runSelectors';
import { runSlice } from '../runSlice';

const stateFor = (text: string, stepIndex = 0) => ({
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
