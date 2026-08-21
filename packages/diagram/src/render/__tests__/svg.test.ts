import { describe, expect, it } from 'vitest';

import { App, Lam, Var } from '@lambda-lens/core';

import { layoutTerm } from '../../layout';
import { renderSvg } from '../svg';

const I = Lam('x', Var(0));
const selfApply = Lam('x', App(Var(0), Var(0)));
const omega = App(selfApply, selfApply);

describe('renderSvg', () => {
  it('I = λx.x — the full document, line by line', () => {
    expect(renderSvg(layoutTerm(I))).toBe(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" class="tromp" viewBox="-4 -4 32 20" width="32" height="20">',
        '<g fill="none" stroke-linecap="square" stroke-width="4">',
        '<line class="var" data-id="body" data-binder="" x1="12" y1="0" x2="12" y2="12" stroke="var(--tromp-var, currentColor)" />',
        '<line class="binder" data-id="" data-hint="x" x1="0" y1="0" x2="24" y2="0" stroke="var(--tromp-binder, currentColor)" />',
        '</g>',
        '</svg>',
      ].join('\n'),
    );
  });

  it('emits one line per primitive, addressable by data-id', () => {
    const layout = layoutTerm(omega);
    const svg = renderSvg(layout);
    expect(svg.match(/<line /g)).toHaveLength(layout.primitives.length);
    for (const p of layout.primitives) {
      expect(svg).toContain(`data-id="${p.id}"`);
    }
  });

  it('scales with the unit and stroke width', () => {
    const svg = renderSvg(layoutTerm(I), { unit: 10, strokeWidth: 2 });
    expect(svg).toContain('viewBox="-2 -2 24 14" width="24" height="14"');
    expect(svg).toContain('stroke-width="2"');
    expect(svg).toContain('x1="10" y1="0" x2="10" y2="10"');
  });

  it('marks primitives inside the redex, and only those', () => {
    const term = Lam('f', App(Var(0), App(I, Var(0))));
    const svg = renderSvg(layoutTerm(term), { redex: ['body', 'arg'] });
    const lines = svg.split('\n').filter(l => l.startsWith('<line'));
    for (const line of lines) {
      const inside = line.includes('data-id="body/arg');
      expect(line.includes(' redex"')).toBe(inside);
      expect(line.includes('--tromp-redex')).toBe(inside);
    }
  });

  it('colors each binder and its variables as one group', () => {
    const term = Lam('x', Lam('y', App(Var(1), Var(0))));
    const svg = renderSvg(layoutTerm(term), { groupColors: 8 });
    const lines = svg.split('\n').filter(l => l.startsWith('<line'));
    const byId = new Map(
      lines.map(l => [/data-id="([^"]*)"/.exec(l)?.[1], l] as const),
    );
    expect(byId.get('')).toContain('data-group="0"');
    expect(byId.get('')).toContain(
      'stroke="var(--tromp-group-0, var(--tromp-binder, currentColor))"',
    );
    expect(byId.get('body/body/fn')).toContain('data-group="0"');
    expect(byId.get('body/body/fn')).toContain('--tromp-group-0');
    expect(byId.get('body')).toContain('data-group="1"');
    expect(byId.get('body/body/arg')).toContain('data-group="1"');
    expect(byId.get('body/body')).not.toContain('data-group');
    expect(byId.get('body/body')).toContain(
      'stroke="var(--tromp-app, currentColor)"',
    );
  });

  it('cycles group colors through the palette', () => {
    const term = Lam('a', Lam('b', Lam('c', Var(0))));
    const svg = renderSvg(layoutTerm(term), { groupColors: 2 });
    expect(svg).toContain('data-group="2"');
    expect(svg).toContain('--tromp-group-0');
    expect(svg).not.toContain('--tromp-group-2');
  });

  it('leaves free variables uncolored', () => {
    const svg = renderSvg(layoutTerm(App(Lam('x', Var(0)), Var(3))), {
      groupColors: 8,
    });
    const free = svg
      .split('\n')
      .find(l => l.startsWith('<line') && l.includes('data-id="arg"'));
    expect(free).not.toContain('data-group');
    expect(free).toContain('stroke="var(--tromp-var, currentColor)"');
  });

  it('lets the redex highlight win over the group color', () => {
    const svg = renderSvg(layoutTerm(omega), { groupColors: 8, redex: [] });
    const lines = svg.split('\n').filter(l => l.startsWith('<line'));
    for (const line of lines) {
      expect(line).not.toContain('--tromp-group');
    }
  });

  it('never hardcodes a color', () => {
    const svg = renderSvg(layoutTerm(omega), { redex: [] });
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3}/);
    expect(svg).not.toMatch(/rgb|hsl/);
    expect(svg.match(/stroke="var\(--tromp-/g)).toHaveLength(
      layoutTerm(omega).primitives.length,
    );
  });

  it('escapes markup in binder hints', () => {
    const svg = renderSvg(layoutTerm(Lam('<a&"b>', Var(0))));
    expect(svg).toContain('data-hint="&lt;a&amp;&quot;b&gt;"');
  });

  it('is deterministic', () => {
    const options = { redex: [] } as const;
    expect(renderSvg(layoutTerm(omega), options)).toBe(
      renderSvg(layoutTerm(omega), options),
    );
  });
});
