import type { GlyphTable, Term } from '@lambda-lens/core';

import type {
  AppEdge,
  BinderLine,
  GlyphBox,
  Layout,
  NodeId,
  Primitive,
  VarLine,
} from './primitives';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

type MutablePrimitive =
  Mutable<BinderLine> | Mutable<VarLine> | Mutable<AppEdge> | Mutable<GlyphBox>;

interface EnvEntry {
  readonly row: number;
  readonly id: NodeId;
}

interface SubLayout {
  readonly cols: number;
  readonly bottom: number;
  readonly root: Mutable<VarLine> | Mutable<GlyphBox>;
}

export function layoutTerm(term: Term, glyphs?: GlyphTable): Layout {
  const primitives: MutablePrimitive[] = [];
  let minY = 0;

  function extend(
    line: Mutable<VarLine> | Mutable<GlyphBox>,
    row: number,
  ): void {
    line.height = Math.max(line.height, row - line.y);
  }

  function child(path: NodeId, segment: 'body' | 'fn' | 'arg'): NodeId {
    return path === '' ? segment : `${path}/${segment}`;
  }

  function go(
    t: Term,
    path: NodeId,
    col: number,
    top: number,
    env: readonly EnvEntry[],
  ): SubLayout {
    const glyph = glyphs?.get(path);
    if (glyph !== undefined) {
      const box: Mutable<GlyphBox> = {
        kind: 'glyph',
        id: path,
        label: glyph.label,
        glyphKind: glyph.kind,
        x: 2 * col + 1,
        y: top,
        height: 1,
      };
      primitives.push(box);
      return { cols: 1, bottom: top + 1, root: box };
    }
    switch (t.kind) {
      case 'var': {
        const binder = env[t.index];
        const y = binder === undefined ? -1 : binder.row;
        minY = Math.min(minY, y);
        const line: Mutable<VarLine> = {
          kind: 'var',
          id: path,
          binderId: binder === undefined ? null : binder.id,
          x: 2 * col + 1,
          y,
          height: 0,
        };
        primitives.push(line);
        return { cols: 1, bottom: y, root: line };
      }
      case 'lam': {
        const body = go(t.body, child(path, 'body'), col, top + 1, [
          { row: top, id: path },
          ...env,
        ]);
        primitives.push({
          kind: 'binder',
          id: path,
          hint: t.hint,
          x: 2 * col,
          y: top,
          width: 2 * body.cols,
        });
        return {
          cols: body.cols,
          bottom: Math.max(body.bottom, top),
          root: body.root,
        };
      }
      case 'app': {
        const fn = go(t.fn, child(path, 'fn'), col, top, env);
        const arg = go(t.arg, child(path, 'arg'), col + fn.cols + 1, top, env);
        const y = Math.max(fn.bottom, arg.bottom, top - 1) + 1;
        extend(fn.root, y);
        extend(arg.root, y);
        primitives.push({
          kind: 'app',
          id: path,
          x: fn.root.x,
          y,
          width: arg.root.x - fn.root.x,
        });
        return { cols: fn.cols + arg.cols + 1, bottom: y, root: fn.root };
      }
    }
  }

  const result = go(term, '', 0, 0, []);
  extend(result.root, result.bottom + 1);
  if (minY < 0) {
    for (const p of primitives) p.y -= minY;
  }
  return {
    width: 2 * result.cols,
    height: result.bottom + 1 - minY,
    primitives: primitives as readonly Primitive[],
  };
}
