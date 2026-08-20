import { describe, expect, it } from 'vitest';

import { sourceChanged, sourceSlice } from '../sourceSlice';

describe('sourceSlice', () => {
  it('replaces the text on sourceChanged', () => {
    const next = sourceSlice.reducer(
      sourceSlice.getInitialState(),
      sourceChanged('(x) => x'),
    );

    expect(next.text).toBe('(x) => x');
  });

  it('exposes the text through selectSourceText', () => {
    const state = { [sourceSlice.reducerPath]: sourceSlice.getInitialState() };

    expect(sourceSlice.selectors.selectSourceText(state)).toBe(
      sourceSlice.getInitialState().text,
    );
  });
});
