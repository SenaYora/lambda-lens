import { useState } from 'react';

import { useSystemAppearance } from './useSystemAppearance';

type Appearance = 'light' | 'dark';

export const useAppearance = (): {
  appearance: Appearance;
  toggleAppearance: () => void;
} => {
  const systemAppearance = useSystemAppearance();
  const [override, setOverride] = useState<Appearance | null>(null);

  const appearance = override ?? systemAppearance;
  const toggleAppearance = () =>
    setOverride(appearance === 'dark' ? 'light' : 'dark');

  return { appearance, toggleAppearance };
};
