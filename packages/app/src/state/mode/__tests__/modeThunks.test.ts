import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { selectAlignment, selectCurrentStep } from '../../run/runSelectors';
import { runSlice, stepChanged } from '../../run/runSlice';
import { sourceChanged, sourceSlice } from '../../source/sourceSlice';
import { modeSlice, selectCompactMode } from '../modeSlice';
import { compactModeToggled } from '../modeThunks';

const storeFor = (text: string) => {
  const store = configureStore({
    reducer: {
      [modeSlice.reducerPath]: modeSlice.reducer,
      [runSlice.reducerPath]: runSlice.reducer,
      [sourceSlice.reducerPath]: sourceSlice.reducer,
    },
  });
  store.dispatch(sourceChanged(text));
  return store;
};

describe('compactModeToggled', () => {
  it('lands on the corresponding wide step and round-trips', () => {
    const store = storeFor('1 + 2;');
    const alignment = selectAlignment(store.getState())!;
    store.dispatch(stepChanged(alignment.narrowSteps));

    store.dispatch(compactModeToggled(false));
    expect(selectCompactMode(store.getState())).toBe(false);
    expect(selectCurrentStep(store.getState())).toBe(alignment.wideSteps);

    store.dispatch(compactModeToggled(true));
    expect(selectCompactMode(store.getState())).toBe(true);
    expect(selectCurrentStep(store.getState())).toBe(alignment.narrowSteps);
  });

  it('does nothing when the mode already matches', () => {
    const store = storeFor('1 + 2;');
    store.dispatch(stepChanged(2));

    store.dispatch(compactModeToggled(true));
    expect(selectCompactMode(store.getState())).toBe(true);
    expect(selectCurrentStep(store.getState())).toBe(2);
  });

  it('still flips the flag when the source does not transpile', () => {
    const store = storeFor('const =');

    store.dispatch(compactModeToggled(false));
    expect(selectCompactMode(store.getState())).toBe(false);
  });
});
