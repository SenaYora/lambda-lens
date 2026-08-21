import { describe, expect, it } from 'vitest';

import { App, Lam, Var } from '@lambda-lens/core';

import { layoutTerm } from '../layout';
import type { Layout, Primitive } from '../primitives';

const I = Lam('x', Var(0));
const K = Lam('x', 'y', Var(1));
const S = Lam('x', 'y', 'z', App(App(Var(2), Var(0)), App(Var(1), Var(0))));
const two = Lam('f', 'x', App(Var(1), App(Var(1), Var(0))));
const selfApply = Lam('x', App(Var(0), Var(0)));
const omega = App(selfApply, selfApply);
const Y = Lam(
  'f',
  App(
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
  ),
);

function byId(layout: Layout): Map<string, Primitive> {
  return new Map(layout.primitives.map(p => [p.id, p]));
}

describe('layoutTerm worked examples', () => {
  it('I = λx.x — one binder, one line dropping through it', () => {
    const layout = layoutTerm(I);
    expect(layout.width).toBe(2);
    expect(layout.height).toBe(1);
    expect(layout.primitives).toHaveLength(2);
    const p = byId(layout);
    expect(p.get('')).toEqual({
      kind: 'binder',
      id: '',
      hint: 'x',
      x: 0,
      y: 0,
      width: 2,
    });
    expect(p.get('body')).toEqual({
      kind: 'var',
      id: 'body',
      binderId: '',
      x: 1,
      y: 0,
      height: 1,
    });
  });

  it('K = λx.λy.x — the x line crosses the λy binder', () => {
    const layout = layoutTerm(K);
    expect(layout.width).toBe(2);
    expect(layout.height).toBe(2);
    const p = byId(layout);
    expect(p.get('')).toEqual({
      kind: 'binder',
      id: '',
      hint: 'x',
      x: 0,
      y: 0,
      width: 2,
    });
    expect(p.get('body')).toEqual({
      kind: 'binder',
      id: 'body',
      hint: 'y',
      x: 0,
      y: 1,
      width: 2,
    });
    expect(p.get('body/body')).toEqual({
      kind: 'var',
      id: 'body/body',
      binderId: '',
      x: 1,
      y: 0,
      height: 2,
    });
  });

  it('2 = λf.λx.f (f x) — inner application bar above the outer one', () => {
    const layout = layoutTerm(two);
    expect(layout.width).toBe(10);
    expect(layout.height).toBe(4);
    const p = byId(layout);
    expect(p.get('')).toMatchObject({ kind: 'binder', y: 0, x: 0, width: 10 });
    expect(p.get('body')).toMatchObject({
      kind: 'binder',
      y: 1,
      x: 0,
      width: 10,
    });
    expect(p.get('body/body/fn')).toEqual({
      kind: 'var',
      id: 'body/body/fn',
      binderId: '',
      x: 1,
      y: 0,
      height: 4,
    });
    expect(p.get('body/body/arg/fn')).toEqual({
      kind: 'var',
      id: 'body/body/arg/fn',
      binderId: '',
      x: 5,
      y: 0,
      height: 3,
    });
    expect(p.get('body/body/arg/arg')).toEqual({
      kind: 'var',
      id: 'body/body/arg/arg',
      binderId: 'body',
      x: 9,
      y: 1,
      height: 1,
    });
    expect(p.get('body/body/arg')).toEqual({
      kind: 'app',
      id: 'body/body/arg',
      x: 5,
      y: 2,
      width: 4,
    });
    expect(p.get('body/body')).toEqual({
      kind: 'app',
      id: 'body/body',
      x: 1,
      y: 3,
      width: 4,
    });
  });

  it('S = λx.λy.λz.(x z) (y z) — two sibling bars joined below', () => {
    const layout = layoutTerm(S);
    expect(layout.width).toBe(14);
    expect(layout.height).toBe(5);
    const p = byId(layout);
    expect(p.get('')).toMatchObject({ kind: 'binder', y: 0, width: 14 });
    expect(p.get('body')).toMatchObject({ kind: 'binder', y: 1, width: 14 });
    expect(p.get('body/body')).toMatchObject({
      kind: 'binder',
      y: 2,
      width: 14,
    });
    expect(p.get('body/body/body/fn/fn')).toMatchObject({
      binderId: '',
      x: 1,
      y: 0,
      height: 5,
    });
    expect(p.get('body/body/body/fn/arg')).toMatchObject({
      binderId: 'body/body',
      x: 5,
      y: 2,
      height: 1,
    });
    expect(p.get('body/body/body/arg/fn')).toMatchObject({
      binderId: 'body',
      x: 9,
      y: 1,
      height: 3,
    });
    expect(p.get('body/body/body/arg/arg')).toMatchObject({
      binderId: 'body/body',
      x: 13,
      y: 2,
      height: 1,
    });
    expect(p.get('body/body/body/fn')).toMatchObject({ x: 1, y: 3, width: 4 });
    expect(p.get('body/body/body/arg')).toMatchObject({ x: 9, y: 3, width: 4 });
    expect(p.get('body/body/body')).toMatchObject({ x: 1, y: 4, width: 8 });
  });

  it('Ω = (λx.x x)(λx.x x) — two top-aligned boxes, one bar between them', () => {
    const layout = layoutTerm(omega);
    expect(layout.width).toBe(14);
    expect(layout.height).toBe(3);
    const p = byId(layout);
    expect(p.get('fn')).toMatchObject({ kind: 'binder', x: 0, y: 0, width: 6 });
    expect(p.get('arg')).toMatchObject({
      kind: 'binder',
      x: 8,
      y: 0,
      width: 6,
    });
    expect(p.get('fn/body/fn')).toMatchObject({ x: 1, y: 0, height: 3 });
    expect(p.get('fn/body/arg')).toMatchObject({ x: 5, y: 0, height: 1 });
    expect(p.get('arg/body/fn')).toMatchObject({ x: 9, y: 0, height: 2 });
    expect(p.get('arg/body/arg')).toMatchObject({ x: 13, y: 0, height: 1 });
    expect(p.get('fn/body')).toMatchObject({ x: 1, y: 1, width: 4 });
    expect(p.get('arg/body')).toMatchObject({ x: 9, y: 1, width: 4 });
    expect(p.get('')).toMatchObject({ kind: 'app', x: 1, y: 2, width: 8 });
  });
});

describe('free variables', () => {
  it('a bare free variable drops from the top edge', () => {
    const layout = layoutTerm(Var(0));
    expect(layout).toEqual({
      width: 2,
      height: 1,
      primitives: [
        { kind: 'var', id: '', binderId: null, x: 1, y: 0, height: 1 },
      ],
    });
  });

  it('λx.y — the free line starts above the binder it does not belong to', () => {
    const layout = layoutTerm(Lam('x', Var(1)));
    const p = byId(layout);
    expect(layout.height).toBe(2);
    expect(p.get('')).toMatchObject({ kind: 'binder', y: 1 });
    expect(p.get('body')).toEqual({
      kind: 'var',
      id: 'body',
      binderId: null,
      x: 1,
      y: 0,
      height: 2,
    });
  });
});

describe('layout invariants', () => {
  const classics: readonly [string, Parameters<typeof layoutTerm>[0]][] = [
    ['I', I],
    ['K', K],
    ['S', S],
    ['two', two],
    ['omega', omega],
    ['Y', Y],
  ];

  it.each(classics)('%s: ids are unique term paths', (_name, term) => {
    const layout = layoutTerm(term);
    const ids = layout.primitives.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(classics)('%s: every binderId resolves to a binder', (_n, term) => {
    const layout = layoutTerm(term);
    const p = byId(layout);
    for (const primitive of layout.primitives) {
      if (primitive.kind !== 'var' || primitive.binderId === null) continue;
      expect(p.get(primitive.binderId)?.kind).toBe('binder');
    }
  });

  it.each(classics)('%s: geometry stays inside the bounds', (_n, term) => {
    const layout = layoutTerm(term);
    for (const p of layout.primitives) {
      expect(Number.isInteger(p.x)).toBe(true);
      expect(Number.isInteger(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      if (p.kind === 'var' || p.kind === 'glyph') {
        expect(p.height).toBeGreaterThan(0);
        expect(p.y + p.height).toBeLessThanOrEqual(layout.height);
      } else {
        expect(p.width).toBeGreaterThan(0);
        expect(p.x + p.width).toBeLessThanOrEqual(layout.width);
      }
    }
  });

  it.each(classics)('%s: layout is deterministic', (_n, term) => {
    expect(layoutTerm(term)).toEqual(layoutTerm(term));
  });

  it('hints change labels, never geometry', () => {
    const strip = (layout: Layout) =>
      layout.primitives.map(p =>
        p.kind === 'binder' ? { ...p, hint: '' } : p,
      );
    expect(strip(layoutTerm(Lam('a', Var(0))))).toEqual(strip(layoutTerm(I)));
  });
});
