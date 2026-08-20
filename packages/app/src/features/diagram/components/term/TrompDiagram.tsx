import { type Ref, useMemo } from 'react';

import type { Term } from '@lambda-lens/core';
import { layoutTerm, renderSvg } from '@lambda-lens/diagram';

type TrompDiagramProps = {
  term: Term;
  label: string;
  ref?: Ref<HTMLDivElement>;
};

export const TrompDiagram = ({ term, label, ref }: TrompDiagramProps) => {
  const svg = useMemo(() => renderSvg(layoutTerm(term)), [term]);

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
