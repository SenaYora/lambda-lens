import { correspondingStep } from '@lambda-lens/transpiler';

import { selectAlignment, selectCurrentStep } from '../run/runSelectors';
import { stepChanged } from '../run/runSlice';
import type { AppDispatch, RootState } from '../store';
import { compactModeChanged, selectCompactMode } from './modeSlice';

export const compactModeToggled =
  (enabled: boolean) =>
  (dispatch: AppDispatch, getState: () => RootState): void => {
    const state = getState();
    if (selectCompactMode(state) === enabled) return;
    const alignment = selectAlignment(state);
    if (alignment !== null) {
      const step = selectCurrentStep(state);
      dispatch(
        stepChanged(
          correspondingStep(alignment, enabled ? 'wide' : 'narrow', step),
        ),
      );
    }
    dispatch(compactModeChanged(enabled));
  };
