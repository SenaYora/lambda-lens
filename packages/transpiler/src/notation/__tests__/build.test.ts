import { describe, expect, it } from 'vitest';

import {
  glyphPath,
  type NotationFrame,
  type NotationTrace,
  reduce,
  type ReductionTrace,
} from '@lambda-lens/core';

import { javascriptToTerm } from '../../languages/javascript';
import { buildNotationTrace } from '../build';

const build = (
  source: string,
  maxSteps = 10_000,
): { trace: ReductionTrace; notation: NotationTrace } => {
  const result = javascriptToTerm(source);
  if (!result.ok) throw new Error(`transpile failed: ${result.error.kind}`);
  const trace = reduce(result.term, { maxSteps });
  return {
    trace,
    notation: buildNotationTrace(trace, result.notation, result.result),
  };
};

const last = (notation: NotationTrace): NotationFrame => {
  const frame = notation.frames.at(-1);
  if (frame === undefined) throw new Error('empty notation trace');
  return frame;
};

describe('buildNotationTrace', () => {
  it('shows a literal program as a single glyph and nothing else', () => {
    const { notation } = build('42;');
    expect(notation.frames).toHaveLength(1);
    expect(last(notation).glyphs.get(glyphPath([]))).toEqual({
      kind: 'natural',
      label: '42',
    });
  });

  it('aggregates 1 + 2 into one run that settles to 3', () => {
    const { trace, notation } = build('1 + 2;');
    const [first] = notation.frames;
    expect(first?.glyphs.size).toBe(3);

    const runs = notation.frames.filter(f => f.enter?.kind === 'beta');
    expect(runs).toHaveLength(1);
    expect(runs[0]?.enter?.caption).toBe(
      `${trace.steps.length} steps inside +`,
    );

    const final = last(notation);
    expect(final.enter?.kind).toBe('collapse');
    expect(final.enter?.caption).toBe('+ settles to 3');
    expect(final.glyphs.get(glyphPath([]))).toEqual({
      kind: 'natural',
      label: '3',
    });
    expect(final.termIndex).toBe(trace.steps.length);
  });

  it('aggregates nested arithmetic under the outermost operator', () => {
    const { notation } = build('(1 + 2) * 3;');
    const runs = notation.frames.filter(
      f => f.enter?.kind === 'beta' && f.enter.caption !== null,
    );
    expect(runs).toHaveLength(1);
    expect(runs[0]?.enter?.caption).toContain('inside *');
    expect(last(notation).glyphs.get(glyphPath([]))).toEqual({
      kind: 'natural',
      label: '9',
    });
  });

  it('keeps user function applications as visible steps', () => {
    const { notation } = build(
      'function add(a, b) {\n  return a + b;\n}\n\nadd(2, 3);',
    );
    const plain = notation.frames.filter(
      f => f.enter?.kind === 'beta' && f.enter.caption === null,
    );
    expect(plain.length).toBeGreaterThan(0);
    for (const frame of plain) {
      expect(frame.enter && frame.enter.to - frame.enter.from).toBe(1);
    }
    expect(last(notation).glyphs.get(glyphPath([]))).toEqual({
      kind: 'natural',
      label: '5',
    });
  });

  it('settles a comparison to a boolean glyph', () => {
    const { notation } = build('1 < 2;');
    expect(last(notation).glyphs.get(glyphPath([]))).toEqual({
      kind: 'boolean',
      label: 'true',
    });
  });

  it('covers the whole trace with the frames it keeps', () => {
    const { trace, notation } = build('(1 + 2) * 3 - 4;');
    let position = 0;
    for (const frame of notation.frames) {
      if (frame.enter === null) continue;
      expect(frame.enter.from).toBeLessThanOrEqual(frame.enter.to);
      if (frame.enter.kind === 'beta') {
        expect(frame.enter.from).toBe(position);
        position = frame.enter.to;
        expect(frame.termIndex).toBe(position);
      } else {
        expect(frame.enter.from).toBe(frame.enter.to);
        expect(frame.termIndex).toBe(position);
      }
    }
    expect(position).toBe(trace.steps.length);
  });

  it('reports a divergent operation as one exhausted run', () => {
    const { trace, notation } = build('1 / 0;', 200);
    expect(trace.outcome).toBe('budget-exhausted');
    const final = last(notation);
    expect(final.enter?.kind).toBe('beta');
    expect(final.enter?.caption).toContain('inside /');
    expect(final.glyphs.get(glyphPath([]))).toBeUndefined();
  });
});
