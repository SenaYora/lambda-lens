import type { RedexPath } from '@lambda-lens/core';

export interface SourceSpan {
  readonly start: number;
  readonly end: number;
}

/**
 * Span side-table for an encoded term, keyed by serialized RedexPaths —
 * the same coordinate system the reducer uses for redex positions. The
 * encoder records one entry per IR node at the root of its subterm; the
 * interior of an encoding constant has no entry of its own and inherits
 * the nearest enclosing one via spanAt.
 */
export type Provenance = ReadonlyMap<string, SourceSpan>;

export function pathKey(path: RedexPath): string {
  return path.join('.');
}

export function spanAt(
  provenance: Provenance,
  path: RedexPath,
): SourceSpan | null {
  for (let length = path.length; length >= 0; length--) {
    const span = provenance.get(pathKey(path.slice(0, length)));
    if (span) return span;
  }
  return null;
}
