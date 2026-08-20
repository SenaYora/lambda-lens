import { describe, expect, it } from 'vitest';

import { sourceChanged } from '../../source/sourceSlice';
import { runSlice, stepChanged } from '../runSlice';

describe('runSlice', () => {
  it('moves to the requested step', () => {
    const state = runSlice.reducer({ stepIndex: 0 }, stepChanged(3));

    expect(state.stepIndex).toBe(3);
  });

  it('clamps negative steps to zero', () => {
    const state = runSlice.reducer({ stepIndex: 2 }, stepChanged(-1));

    expect(state.stepIndex).toBe(0);
  });

  it('resets to step zero when the source changes', () => {
    const state = runSlice.reducer({ stepIndex: 5 }, sourceChanged('x => x'));

    expect(state.stepIndex).toBe(0);
  });
});
