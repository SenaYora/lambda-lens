import type { Term } from '../term';
import type { PathSegment, RedexPath } from './path';
import { termAt } from './path';

/**
 * Paths of the variable occurrences that `substitute(body, arg)` replaces:
 * the occurrences bound by the contracted binder, relative to the body root.
 * They are leaves, so no other path passes through them.
 */
export function substitutionSites(body: Term): readonly RedexPath[] {
  const sites: RedexPath[] = [];
  const go = (t: Term, path: RedexPath, depth: number): void => {
    switch (t.kind) {
      case 'var':
        if (t.index === depth) sites.push(path);
        return;
      case 'lam':
        go(t.body, [...path, 'body'], depth + 1);
        return;
      case 'app':
        go(t.fn, [...path, 'fn'], depth);
        go(t.arg, [...path, 'arg'], depth);
        return;
    }
  };
  go(body, [], 0);
  return sites;
}

/**
 * Where the subterm at `path` lands after contracting the redex at `redex`:
 * zero images when it is erased (an unused argument, the contracted binder
 * itself, a replaced variable occurrence), several when substitution copies
 * it. A subterm's images are position-tracked only; contents at an image can
 * differ when the subterm contains the redex or a substitution site — closed
 * subterms are copied verbatim.
 */
export function forwardPaths(
  before: Term,
  redex: RedexPath,
  path: RedexPath,
): readonly RedexPath[] {
  const relative = pathRelativeTo(redex, path);
  if (relative === null) return [path];
  const [head, ...rest] = relative;
  if (head === undefined) return [redex];
  const body = termAt(before, [...redex, 'fn', 'body']);
  if (body === null) {
    throw new Error(`no redex at [${redex.join(', ')}]`);
  }
  const sites = substitutionSites(body);
  if (head === 'fn') {
    const [second, ...tail] = rest;
    if (second !== 'body') return [];
    if (sites.some(site => pathEquals(site, tail))) return [];
    return [[...redex, ...tail]];
  }
  return sites.map(site => [...redex, ...site, ...rest]);
}

function pathRelativeTo(
  prefix: RedexPath,
  path: RedexPath,
): readonly PathSegment[] | null {
  if (path.length < prefix.length) return null;
  for (let i = 0; i < prefix.length; i++) {
    if (path[i] !== prefix[i]) return null;
  }
  return path.slice(prefix.length);
}

function pathEquals(a: RedexPath, b: RedexPath): boolean {
  return a.length === b.length && a.every((segment, i) => segment === b[i]);
}
