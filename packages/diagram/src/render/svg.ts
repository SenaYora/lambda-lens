import type { RedexPath } from '@lambda-lens/core';

import type { Layout, Primitive } from '../layout';
import { inRedex } from '../match';

export interface RenderOptions {
  readonly unit?: number;
  readonly strokeWidth?: number;
  readonly redex?: RedexPath;
}

export function renderSvg(layout: Layout, options: RenderOptions = {}): string {
  const unit = options.unit ?? 12;
  const strokeWidth = options.strokeWidth ?? unit / 3;
  const margin = strokeWidth;
  const width = layout.width * unit + 2 * margin;
  const height = layout.height * unit + 2 * margin;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" class="tromp" viewBox="${-margin} ${-margin} ${width} ${height}" width="${width}" height="${height}">`,
    `<g fill="none" stroke-linecap="square" stroke-width="${strokeWidth}">`,
    ...layout.primitives.map(p => line(p, unit, options.redex)),
    `</g>`,
    `</svg>`,
  ].join('\n');
}

function line(
  p: Primitive,
  unit: number,
  redex: RedexPath | undefined,
): string {
  const highlighted = redex !== undefined && inRedex(p.id, redex);
  const x1 = p.x * unit;
  const y1 = p.y * unit;
  const x2 = p.kind === 'var' ? x1 : x1 + p.width * unit;
  const y2 = p.kind === 'var' ? y1 + p.height * unit : y1;
  const attrs = [
    `class="${highlighted ? `${p.kind} redex` : p.kind}"`,
    `data-id="${escapeXml(p.id)}"`,
  ];
  if (p.kind === 'binder') {
    attrs.push(`data-hint="${escapeXml(p.hint)}"`);
  }
  if (p.kind === 'var' && p.binderId !== null) {
    attrs.push(`data-binder="${escapeXml(p.binderId)}"`);
  }
  attrs.push(
    `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
    `stroke="var(--tromp-${highlighted ? 'redex' : p.kind}, currentColor)"`,
  );
  return `<line ${attrs.join(' ')} />`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
