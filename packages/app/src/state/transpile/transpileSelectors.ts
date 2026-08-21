import { createSelector } from '@reduxjs/toolkit';

import { javascriptToTerm } from '@lambda-lens/transpiler';

import { selectCompactMode } from '../mode/modeSlice';
import { selectSourceText } from '../source/sourceSlice';

export const selectWideTranspile = createSelector([selectSourceText], text =>
  javascriptToTerm(text, { narrow: false }),
);

export const selectNarrowTranspile = createSelector([selectSourceText], text =>
  javascriptToTerm(text, { narrow: true }),
);

export const selectTranspileResult = createSelector(
  [selectCompactMode, selectNarrowTranspile, selectWideTranspile],
  (compact, narrow, wide) => (compact ? narrow : wide),
);
