import { createSelector } from '@reduxjs/toolkit';

import { reduce } from '@lambda-lens/core';
import { alignTraces } from '@lambda-lens/transpiler';

import { selectCompactMode } from '../mode/modeSlice';
import {
  selectNarrowTranspile,
  selectWideTranspile,
} from '../transpile/transpileSelectors';
import { selectStepIndex } from './runSlice';

export const wideStepBudget = 100_000;
export const narrowStepBudget = 10_000;

export const selectWideTrace = createSelector([selectWideTranspile], result =>
  result.ok ? reduce(result.term, { maxSteps: wideStepBudget }) : null,
);

export const selectNarrowTrace = createSelector(
  [selectNarrowTranspile],
  result =>
    result.ok ? reduce(result.term, { maxSteps: narrowStepBudget }) : null,
);

export const selectAlignment = createSelector(
  [
    selectWideTranspile,
    selectNarrowTranspile,
    selectWideTrace,
    selectNarrowTrace,
  ],
  (wide, narrow, wideTrace, narrowTrace) =>
    wide.ok && narrow.ok && wideTrace !== null && narrowTrace !== null
      ? alignTraces(
          { trace: wideTrace, seeds: wide.seeds },
          { trace: narrowTrace, seeds: narrow.seeds },
        )
      : null,
);

export const selectTrace = createSelector(
  [selectCompactMode, selectNarrowTrace, selectWideTrace],
  (compact, narrow, wide) => (compact ? narrow : wide),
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
  (trace, step) =>
    trace === null ? null : (trace.steps[step]?.before ?? trace.result),
);

export const selectCurrentCaption = createSelector(
  [selectAlignment, selectCompactMode, selectCurrentStep],
  (alignment, compact, step) => {
    if (alignment === null) return null;
    const total = compact ? alignment.narrowSteps : alignment.wideSteps;
    const segment = alignment.segments.find(candidate => {
      const own = compact ? candidate.narrow : candidate.wide;
      return (
        step >= own.from &&
        (step < own.to || (own.to === total && step === total))
      );
    });
    if (segment === undefined || segment.kind !== 'block') return null;
    return compact ? segment.narrowCaption : segment.wideCaption;
  },
);

export const selectRunOutcome = createSelector(
  [selectTrace],
  trace => trace?.outcome ?? null,
);

export const selectOtherModeExhausted = createSelector(
  [selectCompactMode, selectWideTrace, selectNarrowTrace],
  (compact, wide, narrow) => {
    const active = compact ? narrow : wide;
    const other = compact ? wide : narrow;
    return (
      active?.outcome === 'normal-form' && other?.outcome === 'budget-exhausted'
    );
  },
);
