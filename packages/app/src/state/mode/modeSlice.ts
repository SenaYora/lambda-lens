import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

export type ModeState = {
  compact: boolean;
};

const initialState: ModeState = {
  compact: true,
};

export const modeSlice = createSlice({
  name: 'mode',
  initialState,
  reducers: {
    compactModeChanged: (state, action: PayloadAction<boolean>) => {
      state.compact = action.payload;
    },
  },
  selectors: {
    selectCompactMode: state => state.compact,
  },
});

export const { compactModeChanged } = modeSlice.actions;
export const { selectCompactMode } = modeSlice.selectors;
