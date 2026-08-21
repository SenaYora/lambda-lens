import type { RedexPath } from '@lambda-lens/core';

import type { Layout, NodeId, Primitive } from '../layout';
import { inRedex } from '../match';

export interface RenderOptions {
  readonly unit?: number;
  readonly strokeWidth?: number;
  readonly redex?: RedexPath;
  readonly groupColors?: number;
}

export function renderSvg(layout: Layout, options: RenderOptions = {}): string {
  const unit = options.unit ?? 12;
  const strokeWidth = options.strokeWidth ?? unit / 3;
  const margin = strokeWidth;
  const width = layout.width * unit + 2 * margin;
  const height = layout.height * unit + 2 * margin;
  const groups =
    options.groupColors === undefined || options.groupColors <= 0
      ? undefined
      : groupIndices(layout);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" class="tromp" viewBox="${-margin} ${-margin} ${width} ${height}" width="${width}" height="${height}">`,
    `<g fill="none" stroke-linecap="square" stroke-width="${strokeWidth}">`,
    ...layout.primitives.map(p =>
      line(p, unit, options.redex, groups, options.groupColors ?? 0),
    ),
    `</g>`,
    `</svg>`,
  ].join('\n');
}

function groupIndices(layout: Layout): ReadonlyMap<NodeId, number> {
  const binders = layout.primitives
    .filter(p => p.kind === 'binder')
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return new Map(binders.map((binder, index) => [binder.id, index]));
}

function line(
  p: Primitive,
  unit: number,
  redex: RedexPath | undefined,
  groups: ReadonlyMap<NodeId, number> | undefined,
  groupColors: number,
): string {
  const highlighted = redex !== undefined && inRedex(p.id, redex);
  const binderId =
    p.kind === 'binder' ? p.id : p.kind === 'var' ? p.binderId : null;
  const group =
    groups === undefined || binderId === null
      ? undefined
      : groups.get(binderId);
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
  if (group !== undefined) {
    attrs.push(`data-group="${group}"`);
  }
  const fallback = `var(--tromp-${p.kind}, currentColor)`;
  const stroke = highlighted
    ? `var(--tromp-redex, currentColor)`
    : group === undefined
      ? fallback
      : `var(--tromp-group-${group % groupColors}, ${fallback})`;
  attrs.push(
    `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
    `stroke="${stroke}"`,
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
