import { describe, expect, it } from 'vitest';

import { reduce, type ReductionTrace } from '@lambda-lens/core';

import { javascriptToTerm } from '../../languages/javascript';
import { alignTraces, correspondingStep, type TraceAlignment } from '../align';

const transpile = (source: string, narrow: boolean) => {
  const result = javascriptToTerm(source, { narrow });
  if (!result.ok) throw new Error(`transpile failed: ${result.error.kind}`);
  return result;
};

const align = (
  source: string,
  maxSteps = 100_000,
): {
  alignment: TraceAlignment;
  wide: ReductionTrace;
  narrow: ReductionTrace;
} => {
  const wideResult = transpile(source, false);
  const narrowResult = transpile(source, true);
  const wide = reduce(wideResult.term, { maxSteps });
  const narrow = reduce(narrowResult.term, { maxSteps });
  return {
    alignment: alignTraces(
      { trace: wide, seeds: wideResult.seeds },
      { trace: narrow, seeds: narrowResult.seeds },
    ),
    wide,
    narrow,
  };
};

const expectMonotone = (alignment: TraceAlignment): void => {
  for (const from of ['wide', 'narrow'] as const) {
    const total = from === 'wide' ? alignment.wideSteps : alignment.narrowSteps;
    let previous = correspondingStep(alignment, from, 0);
    for (let position = 1; position <= total; position++) {
      const image = correspondingStep(alignment, from, position);
      expect(image).toBeGreaterThanOrEqual(previous);
      previous = image;
    }
  }
  expect(correspondingStep(alignment, 'wide', 0)).toBe(0);
  expect(correspondingStep(alignment, 'narrow', 0)).toBe(0);
  expect(correspondingStep(alignment, 'wide', alignment.wideSteps)).toBe(
    alignment.narrowSteps,
  );
  expect(correspondingStep(alignment, 'narrow', alignment.narrowSteps)).toBe(
    alignment.wideSteps,
  );
};

describe('alignTraces worked examples', () => {
  it('aligns 1 + 2 as one narrowed block', () => {
    const { alignment } = align('1 + 2;');
    expect(alignment.exact).toBe(true);
    expect(alignment.narrowSteps).toBeLessThan(alignment.wideSteps);
    expect(alignment.segments).toHaveLength(1);
    const [segment] = alignment.segments;
    expect(segment!.kind).toBe('block');
    expect(segment!.narrowCaption).toContain('natural addition');
    expect(segment!.narrowCaption).toContain('settles to 3');
    expect(segment!.wideCaption).toContain('integer addition');
    expect(segment!.wideCaption).toContain('settles to 3');
    expectMonotone(alignment);
  });

  it('aligns (1 + 2) * 3 as a single outer block', () => {
    const { alignment } = align('(1 + 2) * 3;');
    expect(alignment.exact).toBe(true);
    expect(alignment.segments).toHaveLength(1);
    expect(alignment.segments[0]!.kind).toBe('block');
    expect(alignment.segments[0]!.narrowCaption).toContain('*');
    expectMonotone(alignment);
  });

  it('maps user steps one to one around the operator block', () => {
    const { alignment } = align('const add = (a, b) => a + b; add(2, 3);');
    expect(alignment.exact).toBe(true);
    const steps = alignment.segments.filter(s => s.kind === 'step');
    expect(steps.length).toBeGreaterThan(0);
    for (const segment of steps) {
      expect(segment.wide).toEqual(segment.narrow);
    }
    expect(alignment.segments.at(-1)!.kind).toBe('block');
    expectMonotone(alignment);
  });

  it('degenerates to the identity when both modes are integer', () => {
    const { alignment } = align('5 - 2;');
    expect(alignment.exact).toBe(true);
    expect(alignment.wideSteps).toBe(alignment.narrowSteps);
    for (const segment of alignment.segments) {
      expect(segment.wide).toEqual(segment.narrow);
    }
    expect(alignment.segments[0]!.wideCaption).toContain(
      'integer subtraction in both modes',
    );
    for (let position = 0; position <= alignment.wideSteps; position++) {
      expect(correspondingStep(alignment, 'wide', position)).toBe(position);
    }
  });

  it('covers a double budget exhaustion without throwing', () => {
    const { alignment, wide, narrow } = align('1 / 0;', 200);
    expect(wide.outcome).toBe('budget-exhausted');
    expect(narrow.outcome).toBe('budget-exhausted');
    expect(alignment.wideSteps).toBe(200);
    expect(alignment.narrowSteps).toBe(200);
    expect(correspondingStep(alignment, 'wide', 500)).toBe(200);
    expect(correspondingStep(alignment, 'narrow', -3)).toBe(0);
    expectMonotone(alignment);
  });

  it('aligns a while loop and round-trips segment boundaries', () => {
    const { alignment, wide, narrow } = align(
      'let i = 0; while (i < 3) { i = i + 1; } i;',
    );
    expect(wide.outcome).toBe('normal-form');
    expect(narrow.outcome).toBe('normal-form');
    expect(alignment.exact).toBe(true);
    expect(alignment.segments.some(s => s.kind === 'step')).toBe(true);
    expect(alignment.segments.some(s => s.kind === 'block')).toBe(true);
    for (const segment of alignment.segments) {
      const wideImage = correspondingStep(
        alignment,
        'narrow',
        segment.narrow.from,
      );
      expect(wideImage).toBe(segment.wide.from);
      expect(correspondingStep(alignment, 'wide', wideImage)).toBe(
        segment.narrow.from,
      );
    }
    expectMonotone(alignment);
  });

  it('aligns width-independent boolean blocks identically', () => {
    const { alignment } = align('true && false;');
    expect(alignment.exact).toBe(true);
    expect(alignment.segments).toHaveLength(1);
    const [segment] = alignment.segments;
    expect(segment!.wide).toEqual(segment!.narrow);
    expect(segment!.narrowCaption).toContain('inside &&');
    expect(segment!.narrowCaption).toContain('settles to false');
    expect(segment!.narrowCaption).not.toContain('integer');
    expectMonotone(alignment);
  });

  it('aligns a literal program trivially', () => {
    const { alignment } = align('5;');
    expect(alignment.wideSteps).toBe(0);
    expect(alignment.narrowSteps).toBe(0);
    expect(alignment.segments).toHaveLength(0);
    expect(correspondingStep(alignment, 'wide', 0)).toBe(0);
  });
});
