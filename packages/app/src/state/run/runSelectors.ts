import { createSelector } from '@reduxjs/toolkit';

import { reduce } from '@lambda-lens/core';
import { buildNotationTrace } from '@lambda-lens/transpiler';

import { selectCompactNotation } from '../notation/notationSlice';
import { selectTranspileResult } from '../transpile/transpileSelectors';
import { selectStepIndex } from './runSlice';

export const stepBudget = 1000;

export const selectTrace = createSelector([selectTranspileResult], result =>
  result.ok ? reduce(result.term, { maxSteps: stepBudget }) : null,
);

export const selectNotationTrace = createSelector(
  [selectTrace, selectTranspileResult],
  (trace, result) =>
    trace !== null && result.ok
      ? buildNotationTrace(trace, result.notation, result.result)
      : null,
);

const selectFrames = createSelector(
  [selectNotationTrace, selectCompactNotation],
  (notation, compact) => (compact ? (notation?.frames ?? null) : null),
);

export const selectStepCount = createSelector(
  [selectTrace, selectFrames],
  (trace, frames) =>
    frames !== null ? frames.length - 1 : (trace?.steps.length ?? 0),
);

export const selectCurrentStep = createSelector(
  [selectStepIndex, selectStepCount],
  (index, count) => Math.min(index, count),
);

export const selectCurrentFrame = createSelector(
  [selectFrames, selectCurrentStep],
  (frames, step) => frames?.[step] ?? null,
);

export const selectCurrentTerm = createSelector(
  [selectTrace, selectCurrentFrame, selectCurrentStep],
  (trace, frame, step) => {
    if (trace === null) return null;
    const index = frame === null ? step : frame.termIndex;
    return trace.steps[index]?.before ?? trace.result;
  },
);

export const selectCurrentGlyphs = createSelector(
  [selectCurrentFrame],
  frame => frame?.glyphs ?? null,
);

export const selectCurrentCaption = createSelector(
  [selectCurrentFrame],
  frame => frame?.enter?.caption ?? null,
);

export const selectRunOutcome = createSelector(
  [selectTrace],
  trace => trace?.outcome ?? null,
);
