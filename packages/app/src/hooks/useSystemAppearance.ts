import { useSyncExternalStore } from 'react';

const darkQuery = '(prefers-color-scheme: dark)';

const subscribe = (onChange: () => void): (() => void) => {
  const media = window.matchMedia(darkQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};

const getSnapshot = (): 'light' | 'dark' =>
  window.matchMedia(darkQuery).matches ? 'dark' : 'light';

export const useSystemAppearance = (): 'light' | 'dark' =>
  useSyncExternalStore(subscribe, getSnapshot);
