import type { RedexPath } from '@lambda-lens/core';

import type { Layout, NodeId } from '../layout';
import { idFromPath } from '../layout';

export interface LayoutMatch {
  readonly forward: ReadonlyMap<NodeId, readonly NodeId[]>;
  readonly backward: ReadonlyMap<NodeId, NodeId>;
}

export function inRedex(id: NodeId, redex: RedexPath): boolean {
  return isWithin(idFromPath(redex), id);
}

export function matchLayouts(
  before: Layout,
  after: Layout,
  redex: RedexPath,
): LayoutMatch {
  const redexId = idFromPath(redex);
  const binderId = join(redexId, 'fn');
  const bodyId = join(binderId, 'body');
  const argId = join(redexId, 'arg');

  const sites = before.primitives
    .filter(p => p.kind === 'var' && p.binderId === binderId)
    .map(p => relative(bodyId, p.id));

  function origin(id: NodeId): NodeId {
    if (!isWithin(redexId, id)) return id;
    const local = relative(redexId, id);
    const site = sites.find(s => isWithin(s, local));
    return site === undefined
      ? join(bodyId, local)
      : join(argId, relative(site, local));
  }

  const forward = new Map<NodeId, NodeId[]>(
    before.primitives.map(p => [p.id, []]),
  );
  const backward = new Map<NodeId, NodeId>();
  for (const p of after.primitives) {
    const from = origin(p.id);
    const targets = forward.get(from);
    if (targets === undefined) {
      throw new Error(
        `after primitive '${p.id}' traces back to '${from}', which is not in the before layout — the layouts do not differ by the redex at [${redex.join(', ')}]`,
      );
    }
    targets.push(p.id);
    backward.set(p.id, from);
  }
  return { forward, backward };
}

function join(prefix: NodeId, suffix: NodeId): NodeId {
  if (prefix === '') return suffix;
  return suffix === '' ? prefix : `${prefix}/${suffix}`;
}

function isWithin(prefix: NodeId, id: NodeId): boolean {
  return prefix === '' || id === prefix || id.startsWith(`${prefix}/`);
}

function relative(prefix: NodeId, id: NodeId): NodeId {
  if (prefix === '') return id;
  return id === prefix ? '' : id.slice(prefix.length + 1);
}
