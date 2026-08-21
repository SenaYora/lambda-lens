import { type Ref, useMemo } from 'react';

import type { Term } from '@lambda-lens/core';
import { layoutTerm, renderSvg } from '@lambda-lens/diagram';

const groupColors = 8;

type TrompDiagramProps = {
  term: Term;
  label: string;
  colorized?: boolean;
  ref?: Ref<HTMLDivElement>;
};

export const TrompDiagram = ({
  term,
  label,
  colorized = false,
  ref,
}: TrompDiagramProps) => {
  const svg = useMemo(
    () =>
      renderSvg(layoutTerm(term), {
        groupColors: colorized ? groupColors : undefined,
      }),
    [term, colorized],
  );

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      style={{ lineHeight: 0, padding: 'var(--space-4)' }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
