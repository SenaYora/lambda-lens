import { describe, expect, it } from 'vitest';

import {
  App,
  churchEncoding,
  type GlyphTable,
  Lam,
  Var,
} from '@lambda-lens/core';

import { layoutTerm } from '../layout';
import type { Layout, Primitive } from '../primitives';

const { fromNatural } = churchEncoding.naturals;

function byId(layout: Layout): Map<string, Primitive> {
  return new Map(layout.primitives.map(p => [p.id, p]));
}

describe('layoutTerm with glyphs', () => {
  it('draws a fully collapsed term as a single box with a root line', () => {
    const glyphs: GlyphTable = new Map([['', { kind: 'natural', label: '3' }]]);
    const layout = layoutTerm(fromNatural(3), glyphs);
    expect(layout.primitives).toEqual([
      {
        kind: 'glyph',
        id: '',
        label: '3',
        glyphKind: 'natural',
        x: 1,
        y: 0,
        height: 2,
      },
    ]);
    expect(layout.width).toBe(2);
    expect(layout.height).toBe(2);
  });

  it('attaches an application bar to the glyph root line', () => {
    // (λx. x) applied to a collapsed numeral: the argument column is a box.
    const term = App(Lam('x', Var(0)), fromNatural(2));
    const glyphs: GlyphTable = new Map([
      ['arg', { kind: 'natural', label: '2' }],
    ]);
    const layout = layoutTerm(term, glyphs);
    const p = byId(layout);
    expect(p.get('arg')).toEqual({
      kind: 'glyph',
      id: 'arg',
      label: '2',
      glyphKind: 'natural',
      x: 5,
      y: 0,
      // The bar sits one row below both subdiagrams; the box line reaches it.
      height: 2,
    });
    expect(p.get('')).toMatchObject({ kind: 'app', y: 2 });
  });

  it('stops recursing below a glyph path', () => {
    const term = App(Lam('x', Var(0)), fromNatural(2));
    const glyphs: GlyphTable = new Map([
      ['arg', { kind: 'natural', label: '2' }],
    ]);
    const layout = layoutTerm(term, glyphs);
    expect(layout.primitives.some(p => p.id.startsWith('arg/'))).toBe(false);
  });

  it('lays out the same term in full without a table', () => {
    const term = App(Lam('x', Var(0)), fromNatural(2));
    const layout = layoutTerm(term);
    expect(layout.primitives.some(p => p.id.startsWith('arg/'))).toBe(true);
    expect(layout.primitives.every(p => p.kind !== 'glyph')).toBe(true);
  });
});
