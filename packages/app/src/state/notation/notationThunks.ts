import { selectCurrentStep, selectNotationTrace } from '../run/runSelectors';
import { stepChanged } from '../run/runSlice';
import type { AppDispatch, RootState } from '../store';
import { compactNotationChanged, selectCompactNotation } from './notationSlice';

export const compactNotationToggled =
  (enabled: boolean) =>
  (dispatch: AppDispatch, getState: () => RootState): void => {
    const state = getState();
    if (selectCompactNotation(state) === enabled) return;
    const step = selectCurrentStep(state);
    const frames = selectNotationTrace(state)?.frames;
    if (frames !== undefined && frames.length > 0) {
      if (enabled) {
        let target = 0;
        frames.forEach((frame, index) => {
          if (frame.termIndex <= step) target = index;
        });
        dispatch(stepChanged(target));
      } else {
        const frame = frames[Math.min(step, frames.length - 1)];
        dispatch(stepChanged(frame?.termIndex ?? 0));
      }
    }
    dispatch(compactNotationChanged(enabled));
  };
