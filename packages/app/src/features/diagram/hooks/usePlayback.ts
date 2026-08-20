import { useEffect, useState } from 'react';

import {
  selectCurrentStep,
  selectStepCount,
  stepChanged,
  useAppDispatch,
  useAppSelector,
} from '@/state';

export const usePlayback = () => {
  const dispatch = useAppDispatch();
  const step = useAppSelector(selectCurrentStep);
  const stepCount = useAppSelector(selectStepCount);
  const [playing, setPlaying] = useState(false);
  const [intervalMs, setIntervalMs] = useState(500);

  const atEnd = step >= stepCount;

  useEffect(() => {
    if (!playing) return;
    if (atEnd) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(
      () => dispatch(stepChanged(step + 1)),
      intervalMs,
    );
    return () => window.clearTimeout(id);
  }, [playing, atEnd, step, intervalMs, dispatch]);

  const togglePlay = () => {
    if (!playing && atEnd) dispatch(stepChanged(0));
    setPlaying(!playing);
  };

  const seek = (target: number) => dispatch(stepChanged(target));

  return {
    step,
    stepCount,
    playing,
    intervalMs,
    togglePlay,
    seek,
    setIntervalMs,
  };
};
