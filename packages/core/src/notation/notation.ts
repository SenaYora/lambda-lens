import type { RedexPath } from '../reduction';

export type GlyphKind = 'natural' | 'integer' | 'boolean' | 'operator';

/** A subterm drawn as a compact labeled box instead of its full structure. */
export interface Glyph {
  readonly kind: GlyphKind;
  readonly label: string;
}

/**
 * Collapsed regions of one term, keyed by glyphPath. Layout stops recursing
 * at these paths and draws the glyph; everything else renders as usual.
 */
export type GlyphTable = ReadonlyMap<string, Glyph>;

/** Key for a GlyphTable — the same `fn/arg/body` format diagram node ids use. */
export function glyphPath(path: RedexPath): string {
  return path.join('/');
}

export type NotationStepKind = 'beta' | 'reveal' | 'collapse';

/** How a frame was entered from the previous one. */
export interface NotationEntry {
  readonly kind: NotationStepKind;
  /**
   * Full-trace steps this entry covers: indices [from, to). Empty
   * (from === to) for representation steps, which change only how the
   * term is drawn.
   */
  readonly from: number;
  readonly to: number;
  readonly caption: string | null;
}

export interface NotationFrame {
  /**
   * Index into the full trace's term sequence: steps[termIndex].before,
   * or the trace result when termIndex === steps.length.
   */
  readonly termIndex: number;
  readonly glyphs: GlyphTable;
  /** Null on the first frame. */
  readonly enter: NotationEntry | null;
}

/**
 * The compact view of a ReductionTrace: every frame references a real term
 * of the full trace — glyph tables and captions change how it is shown,
 * never what it is. See docs/compact-notation.md.
 */
export interface NotationTrace {
  readonly frames: readonly NotationFrame[];
}
