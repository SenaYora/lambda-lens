import { describe, expect, it } from 'vitest';

import { modeSlice } from '../../mode/modeSlice';
import { sourceSlice } from '../../source/sourceSlice';
import {
  selectNarrowTranspile,
  selectTranspileResult,
  selectWideTranspile,
} from '../transpileSelectors';

const stateFor = (text: string, compact = true) => ({
  [modeSlice.reducerPath]: { compact },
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

  it('serves the active mode transpilation', () => {
    const text = '1 + 2;';

    expect(selectTranspileResult(stateFor(text, true))).toBe(
      selectNarrowTranspile(stateFor(text, true)),
    );
    expect(selectTranspileResult(stateFor(text, false))).toBe(
      selectWideTranspile(stateFor(text, false)),
    );
  });
});
