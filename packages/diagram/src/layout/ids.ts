import type { PathSegment, RedexPath } from '@lambda-lens/core';

import type { NodeId } from './primitives';

export function idFromPath(path: RedexPath): NodeId {
  return path.join('/');
}

export function pathFromId(id: NodeId): RedexPath {
  if (id === '') return [];
  return id.split('/').map(segment => {
    if (segment !== 'body' && segment !== 'fn' && segment !== 'arg') {
      throw new Error(`'${id}' is not a term path id`);
    }
    return segment satisfies PathSegment;
  });
}
