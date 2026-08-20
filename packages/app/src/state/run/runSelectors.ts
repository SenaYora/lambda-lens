import { createSelector } from '@reduxjs/toolkit';

import { reduce } from '@lambda-lens/core';

import { selectTranspileResult } from '../transpile/transpileSelectors';
import { selectStepIndex } from './runSlice';

export const stepBudget = 1000;

export const selectTrace = createSelector([selectTranspileResult], result =>
  result.ok ? reduce(result.term, { maxSteps: stepBudget }) : null,
);

export const selectStepCount = createSelector(
  [selectTrace],
  trace => trace?.steps.length ?? 0,
);

export const selectCurrentStep = createSelector(
  [selectStepIndex, selectStepCount],
  (index, count) => Math.min(index, count),
);

export const selectCurrentTerm = createSelector(
  [selectTrace, selectCurrentStep],
  (trace, step) => {
    if (trace === null) return null;
    return trace.steps[step]?.before ?? trace.result;
  },
);

export const selectRunOutcome = createSelector(
  [selectTrace],
  trace => trace?.outcome ?? null,
);
