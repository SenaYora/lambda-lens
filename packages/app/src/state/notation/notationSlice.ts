import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

export type NotationState = {
  compact: boolean;
};

const initialState: NotationState = {
  compact: true,
};

export const notationSlice = createSlice({
  name: 'notation',
  initialState,
  reducers: {
    compactNotationChanged: (state, action: PayloadAction<boolean>) => {
      state.compact = action.payload;
    },
  },
  selectors: {
    selectCompactNotation: state => state.compact,
  },
});

export const { compactNotationChanged } = notationSlice.actions;
export const { selectCompactNotation } = notationSlice.selectors;
