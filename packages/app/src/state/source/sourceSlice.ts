import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

export type SourceState = {
  text: string;
};

const initialState: SourceState = {
  text: 'function add(a, b) {\n  return a + b;\n}\n\nadd(2, 3);',
};

export const sourceSlice = createSlice({
  name: 'source',
  initialState,
  reducers: {
    sourceChanged: (state, action: PayloadAction<string>) => {
      state.text = action.payload;
    },
  },
  selectors: {
    selectSourceText: state => state.text,
  },
});

export const { sourceChanged } = sourceSlice.actions;
export const { selectSourceText } = sourceSlice.selectors;
