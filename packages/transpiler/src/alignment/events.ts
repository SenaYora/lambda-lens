import {
  forwardPaths,
  type RedexPath,
  type ReductionTrace,
} from '@lambda-lens/core';

import type { EncodingSeed } from '../seeds';

export type TraceEvent =
  | { readonly kind: 'step'; readonly index: number }
  | {
      readonly kind: 'block';
      readonly seed: number;
      readonly from: number;
      readonly to: number;
      readonly root: RedexPath | null;
    };

interface Tracked {
  path: RedexPath;
  readonly seed: number;
}

interface OpenBlock {
  readonly seed: number;
  readonly from: number;
  root: RedexPath | null;
}

export function samePath(a: RedexPath, b: RedexPath): boolean {
  return a.length === b.length && a.every((segment, i) => segment === b[i]);
}

function isPrefix(prefix: RedexPath, path: RedexPath): boolean {
  return (
    prefix.length <= path.length &&
    prefix.every((segment, i) => segment === path[i])
  );
}

/**
 * Splits a trace into user-level steps and machinery blocks. A block opens
 * when a seeded operator is consumed outside any open machinery and runs
 * until the next step whose redex falls outside every tracked region —
 * nested operator opens extend the enclosing block rather than anchoring
 * one of their own, because machinery may force nested operators a
 * different number of times per encoding width. Events tile
 * [0, trace.steps.length) exactly.
 */
export function traceEvents(
  trace: ReductionTrace,
  seeds: readonly EncodingSeed[],
): readonly TraceEvent[] {
  let markers: Tracked[] = seeds.flatMap((seed, index) =>
    seed.kind === 'operator' ? [{ path: seed.path, seed: index }] : [],
  );
  let regions: Tracked[] = [];
  const events: TraceEvent[] = [];
  let block: OpenBlock | null = null;

  for (let index = 0; index < trace.steps.length; index++) {
    const step = trace.steps[index];
    if (step === undefined) break;
    const fnPath: RedexPath = [...step.redex, 'fn'];

    for (const region of regions) {
      if (samePath(region.path, fnPath)) region.path = step.redex;
    }
    if (block?.root && samePath(block.root, fnPath)) block.root = step.redex;

    let opened: Tracked | null = null;
    const appliedAt = markers.findIndex(m => samePath(m.path, fnPath));
    if (appliedAt >= 0) {
      const marker = markers[appliedAt];
      if (marker !== undefined) {
        opened = { path: step.redex, seed: marker.seed };
        markers.splice(appliedAt, 1);
      }
    } else {
      const containsAt = markers.findIndex(
        m => m.path.length < step.redex.length && isPrefix(m.path, step.redex),
      );
      if (containsAt >= 0) {
        const marker = markers[containsAt];
        if (marker !== undefined) {
          opened = { path: marker.path, seed: marker.seed };
          markers.splice(containsAt, 1);
        }
      }
    }

    const machinery =
      opened !== null || regions.some(r => isPrefix(r.path, step.redex));
    if (machinery) {
      if (block === null) {
        const controlling =
          regions
            .filter(r => isPrefix(r.path, step.redex))
            .reduce<Tracked | null>(
              (outer, r) =>
                outer === null || r.path.length < outer.path.length ? r : outer,
              null,
            ) ?? opened;
        if (controlling === null) throw new Error('machinery without a region');
        block = {
          seed: controlling.seed,
          from: index,
          root: [...controlling.path],
        };
      }
    } else {
      if (block !== null) {
        events.push({
          kind: 'block',
          seed: block.seed,
          from: block.from,
          to: index,
          root: block.root,
        });
        block = null;
      }
      events.push({ kind: 'step', index });
    }

    if (opened !== null) regions.push(opened);

    const forward = (list: Tracked[]): Tracked[] =>
      list.flatMap(item =>
        forwardPaths(step.before, step.redex, item.path).map(path => ({
          path,
          seed: item.seed,
        })),
      );
    markers = forward(markers);
    regions = forward(regions);
    if (block?.root) {
      const [image] = forwardPaths(step.before, step.redex, block.root);
      block.root = image ?? null;
    }
  }

  if (block !== null) {
    events.push({
      kind: 'block',
      seed: block.seed,
      from: block.from,
      to: trace.steps.length,
      root: block.root,
    });
  }
  return events;
}
