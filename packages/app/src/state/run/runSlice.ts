import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

import { sourceChanged } from '../source/sourceSlice';

export type RunState = {
  stepIndex: number;
};

const initialState: RunState = {
  stepIndex: 0,
};

export const runSlice = createSlice({
  name: 'run',
  initialState,
  reducers: {
    stepChanged: (state, action: PayloadAction<number>) => {
      state.stepIndex = Math.max(0, action.payload);
    },
  },
  extraReducers: builder => {
    builder.addCase(sourceChanged, state => {
      state.stepIndex = 0;
    });
  },
  selectors: {
    selectStepIndex: state => state.stepIndex,
  },
});

export const { stepChanged } = runSlice.actions;
export const { selectStepIndex } = runSlice.selectors;
