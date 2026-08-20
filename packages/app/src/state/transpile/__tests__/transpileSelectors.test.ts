import { describe, expect, it } from 'vitest';

import { sourceSlice } from '../../source/sourceSlice';
import { selectTranspileResult } from '../transpileSelectors';

const stateFor = (text: string) => ({
  [sourceSlice.reducerPath]: { text },
});

describe('selectTranspileResult', () => {
  it('transpiles the current source to a term', () => {
    const result = selectTranspileResult(stateFor('x => x'));

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.term.kind).toBe('lam');
  });

  it('memoizes on the source text', () => {
    const text = 'x => x';

    expect(selectTranspileResult(stateFor(text))).toBe(
      selectTranspileResult(stateFor(text)),
    );
  });
});
