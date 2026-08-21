import type { GlyphKind } from '@lambda-lens/core';

export type NodeId = string;

export interface BinderLine {
  readonly kind: 'binder';
  readonly id: NodeId;
  readonly hint: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export interface VarLine {
  readonly kind: 'var';
  readonly id: NodeId;
  readonly binderId: NodeId | null;
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface AppEdge {
  readonly kind: 'app';
  readonly id: NodeId;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/**
 * A collapsed subterm drawn as a compact labeled box. It occupies one
 * column; the box fills rows y..y+1 and its root line continues from the
 * box bottom down to y + height, where application bars attach like on a
 * variable line.
 */
export interface GlyphBox {
  readonly kind: 'glyph';
  readonly id: NodeId;
  readonly label: string;
  readonly glyphKind: GlyphKind;
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export type Primitive = BinderLine | VarLine | AppEdge | GlyphBox;

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly primitives: readonly Primitive[];
}
