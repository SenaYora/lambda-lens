import { Box, Code } from '@radix-ui/themes';
import { useMemo } from 'react';

import { printTerm, type Term, toNamed } from '@lambda-lens/core';

type TermNotationProps = {
  term: Term;
};

export const TermNotation = ({ term }: TermNotationProps) => {
  const notation = useMemo(() => {
    const named = toNamed(term);
    return named.ok ? printTerm(named.term) : null;
  }, [term]);

  if (notation === null) return null;

  return (
    <Box
      px="4"
      py="2"
      flexShrink="0"
      overflowX="auto"
      style={{ borderTop: '1px solid var(--gray-a5)' }}
    >
      <Code variant="ghost" color="gray" size="2" wrap="nowrap">
        {notation}
      </Code>
    </Box>
  );
};
