import { createSelector } from '@reduxjs/toolkit';

import { javascriptToTerm } from '@lambda-lens/transpiler';

import { selectSourceText } from '../source/sourceSlice';

export const selectTranspileResult = createSelector([selectSourceText], text =>
  javascriptToTerm(text),
);
