import { describe, expect, it } from 'vitest';

import { modeSlice } from '../../mode/modeSlice';
import { sourceSlice } from '../../source/sourceSlice';
import { selectTranspileResult } from '../../transpile/transpileSelectors';
import {
  selectAlignment,
  selectCurrentCaption,
  selectCurrentStep,
  selectCurrentTerm,
  selectOtherModeExhausted,
  selectStepCount,
  selectTrace,
} from '../runSelectors';
import { runSlice } from '../runSlice';

const stateFor = (text: string, stepIndex = 0, compact = false) => ({
  [modeSlice.reducerPath]: { compact },
  [runSlice.reducerPath]: { stepIndex },
  [sourceSlice.reducerPath]: { text },
});

const redex = '((x) => x)((y) => y)';
const arithmetic = '1 + 2;';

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
  it('is the transpiled term at step zero in each mode', () => {
    for (const compact of [false, true]) {
      const state = stateFor(redex, 0, compact);
      const result = selectTranspileResult(state);

      expect(result.ok).toBe(true);
      if (result.ok) expect(selectCurrentTerm(state)).toBe(result.term);
    }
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

describe('the two modes', () => {
  it('reduces fewer steps in compact mode', () => {
    const compactCount = selectStepCount(stateFor(arithmetic, 0, true));
    const wideCount = selectStepCount(stateFor(arithmetic));

    expect(compactCount).toBeGreaterThan(0);
    expect(compactCount).toBeLessThan(wideCount);
  });

  it('serves different terms per mode for a narrowed program', () => {
    const compactTerm = selectCurrentTerm(stateFor(arithmetic, 0, true));
    const wideTerm = selectCurrentTerm(stateFor(arithmetic));

    expect(compactTerm).not.toBeNull();
    expect(wideTerm).not.toBeNull();
    expect(compactTerm).not.toEqual(wideTerm);
  });

  it('aligns the two traces exactly', () => {
    const alignment = selectAlignment(stateFor(arithmetic));

    expect(alignment).not.toBeNull();
    expect(alignment!.exact).toBe(true);
    expect(alignment!.narrowSteps).toBeLessThan(alignment!.wideSteps);
  });

  it('is null alignment when the source does not transpile', () => {
    expect(selectAlignment(stateFor('const ='))).toBeNull();
  });
});

describe('selectCurrentCaption', () => {
  it('captions machinery steps in both modes', () => {
    const compact = selectCurrentCaption(stateFor(arithmetic, 1, true));
    const wide = selectCurrentCaption(stateFor(arithmetic, 1));

    expect(compact).toContain('natural addition');
    expect(compact).toContain('settles to 3');
    expect(wide).toContain('integer addition');
  });

  it('shows no caption on a user-level step', () => {
    expect(selectCurrentCaption(stateFor(redex, 0))).toBeNull();
  });

  it('shows no caption without a trace', () => {
    expect(selectCurrentCaption(stateFor('const ='))).toBeNull();
  });
});

describe('selectOtherModeExhausted', () => {
  it('is false when both modes finish', () => {
    expect(selectOtherModeExhausted(stateFor(arithmetic, 0, true))).toBe(false);
  });
});
