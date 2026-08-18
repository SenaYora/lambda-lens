import type { Term } from '../term';

export type PathSegment = 'body' | 'fn' | 'arg';

/** Position of a subterm: the child edges from the root. `[]` is the root itself. */
export type RedexPath = readonly PathSegment[];

/** The subterm at `path`, or null if the path walks off the tree. */
export function termAt(term: Term, path: RedexPath): Term | null {
  let current = term;
  for (const segment of path) {
    if (segment === 'body') {
      if (current.kind !== 'lam') return null;
      current = current.body;
    } else {
      if (current.kind !== 'app') return null;
      current = segment === 'fn' ? current.fn : current.arg;
    }
  }
  return current;
}
