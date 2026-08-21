import {
  churchEncoding,
  type Encoding,
  forwardPaths,
  type Glyph,
  glyphPath,
  type GlyphTable,
  type NotationFrame,
  type NotationTrace,
  type RedexPath,
  type ReductionTrace,
  substitutionSites,
  type Term,
  termAt,
} from '@lambda-lens/core';

import type { NotationSeed, ResultKind } from './seeds';

interface ValueMarker {
  readonly path: RedexPath;
  readonly glyph: Glyph;
  /** Operators only: the value kind their machinery settles into. */
  readonly result: ResultKind | null;
}

/** Machinery descended from a consumed operator — steps inside it aggregate. */
interface RegionMarker {
  readonly path: RedexPath;
  readonly label: string;
  readonly result: ResultKind | null;
}

/**
 * Compiles the full trace into its compact view. Every frame references a
 * real term of the trace; the builder only tracks how to draw it — which
 * subterms are still intact encoded values (glyphs), which are operator
 * machinery (regions, whose interior steps aggregate into one frame), and
 * which are operand copies inside machinery (islands, exempt from
 * aggregation so user code stays visible). See docs/compact-notation.md.
 */
export function buildNotationTrace(
  trace: ReductionTrace,
  seeds: readonly NotationSeed[],
  result: ResultKind | null = null,
  encoding: Encoding = churchEncoding,
): NotationTrace {
  let values: ValueMarker[] = seeds.map(seed => ({
    path: seed.path,
    glyph: seed.glyph,
    result: seed.result ?? null,
  }));
  let regions: RegionMarker[] = [];
  let islands: RedexPath[] = [];
  const frames: NotationFrame[] = [];
  let run: { from: number; label: string } | null = null;

  const termOf = (index: number): Term =>
    trace.steps[index]?.before ?? trace.result;

  const snapshot = (): GlyphTable =>
    new Map(values.map(v => [glyphPath(v.path), v.glyph]));

  const readValue = (term: Term, kind: ResultKind | null): Glyph | null => {
    if (kind === 'natural') {
      const natural = encoding.naturals.readNatural(term);
      return natural === null
        ? null
        : { kind: 'natural', label: String(natural) };
    }
    if (kind !== 'boolean') {
      const integer = encoding.integers.readInteger(term);
      if (integer !== null) {
        return { kind: 'integer', label: String(integer) };
      }
      if (kind === 'integer') return null;
    }
    const boolean = encoding.booleans.readBoolean(term);
    if (boolean !== null) {
      return { kind: 'boolean', label: String(boolean) };
    }
    if (kind === 'boolean') return null;
    const natural = encoding.naturals.readNatural(term);
    return natural === null
      ? null
      : { kind: 'natural', label: String(natural) };
  };

  const removeWithin = (prefix: RedexPath): void => {
    values = values.filter(v => !isPrefix(prefix, v.path));
    regions = regions.filter(m => !isPrefix(prefix, m.path));
    islands = islands.filter(p => !isPrefix(prefix, p));
  };

  const collapse = (
    termIndex: number,
    path: RedexPath,
    kind: ResultKind | null,
    caption: (label: string) => string,
  ): void => {
    if (values.some(v => samePath(v.path, path))) return;
    const sub = termAt(termOf(termIndex), path);
    if (sub === null) return;
    const glyph = readValue(sub, kind);
    if (glyph === null) return;
    removeWithin(path);
    values.push({ path, glyph, result: null });
    frames.push({
      termIndex,
      glyphs: snapshot(),
      enter: {
        kind: 'collapse',
        from: termIndex,
        to: termIndex,
        caption: caption(glyph.label),
      },
    });
  };

  const collapseSettled = (termIndex: number): void => {
    for (const region of [...regions]) {
      collapse(
        termIndex,
        region.path,
        region.result,
        label => `${region.label} settles to ${label}`,
      );
    }
    for (const island of [...islands]) {
      collapse(
        termIndex,
        island,
        null,
        label => `a subterm settles to ${label}`,
      );
    }
    collapse(termIndex, [], result, label => `the result settles to ${label}`);
  };

  const flushRun = (boundary: number): void => {
    if (run === null) return;
    const count = boundary - run.from;
    frames.push({
      termIndex: boundary,
      glyphs: snapshot(),
      enter: {
        kind: 'beta',
        from: run.from,
        to: boundary,
        caption: `${count} ${count === 1 ? 'step' : 'steps'} inside ${run.label}`,
      },
    });
    run = null;
    collapseSettled(boundary);
  };

  frames.push({ termIndex: 0, glyphs: snapshot(), enter: null });

  for (let i = 0; i < trace.steps.length; i++) {
    const step = trace.steps[i];
    if (step === undefined) break;
    const { before, redex } = step;
    const fnPath: RedexPath = [...redex, 'fn'];

    const newRegions: (RegionMarker & { pre: RedexPath })[] = [];
    const newIslands: { path: RedexPath; pre: RedexPath }[] = [];
    const reveals: string[] = [];

    const operandIslands = (): void => {
      const argPath: RedexPath = [...redex, 'arg'];
      // No island when the operand is exactly a marker already: a glyph is
      // compact (and has no redexes to exempt), and a region or island at
      // the operand's root maps onto the substitution sites itself. A marker
      // merely containing the operand transfers no such protection.
      const covered =
        values.some(v => samePath(v.path, argPath)) ||
        regions.some(m => samePath(m.path, argPath)) ||
        islands.some(p => samePath(p, argPath));
      if (covered) return;
      const fn = termAt(before, fnPath);
      if (fn === null || fn.kind !== 'lam') return;
      for (const site of substitutionSites(fn.body)) {
        const path = [...redex, ...site];
        newIslands.push({ path, pre: path });
      }
    };

    // The redex applies a glyph: an operator opens into machinery, a value
    // is peeled one representation level.
    const applied = values.find(v => samePath(v.path, fnPath));
    if (applied !== undefined) {
      values = values.filter(v => v !== applied);
      if (applied.glyph.kind === 'operator') {
        newRegions.push({
          path: redex,
          label: applied.glyph.label,
          result: applied.result,
          pre: fnPath,
        });
        operandIslands();
      } else {
        reveals.push(revealValue(applied, before, values, encoding));
      }
    }

    // The redex sits inside a glyph (an operator constant carrying its own
    // redexes, like the Y-based DIVIDE): the glyph becomes machinery.
    const entered = values.find(v => isPrefix(v.path, redex));
    if (entered !== undefined) {
      values = values.filter(v => v !== entered);
      if (entered.glyph.kind === 'operator') {
        newRegions.push({
          path: entered.path,
          label: entered.glyph.label,
          result: entered.result,
          pre: entered.path,
        });
      } else {
        reveals.push(`${entered.glyph.kind} ${entered.glyph.label} unfolds`);
      }
    }

    // Machinery or an island reduced to a lambda and got applied. When the
    // application happens inside another region, that machinery is consuming
    // the result — the applied region is spent and dissolves into it.
    // Otherwise the contractum is still the same computation, one level
    // further along, so the region follows it.
    const rebasedRegions = regions.filter(m => samePath(m.path, fnPath));
    if (rebasedRegions.length > 0) {
      regions = regions.filter(m => !rebasedRegions.includes(m));
      if (regions.some(m => isPrefix(m.path, redex))) {
        // The island the spent region grew inside was its operand slot —
        // machinery through and through, so it dissolves along with it.
        islands = islands.filter(p => !samePath(p, redex));
      } else {
        for (const m of rebasedRegions) {
          newRegions.push({ ...m, path: redex, pre: fnPath });
        }
        operandIslands();
      }
    }
    if (islands.some(p => samePath(p, fnPath))) {
      islands = islands.filter(p => !samePath(p, fnPath));
      newIslands.push({ path: redex, pre: fnPath });
    }

    const controlling = [
      ...regions.map(m => ({ path: m.path, region: true })),
      ...newRegions.map(m => ({ path: m.path, region: true })),
      ...islands.map(path => ({ path, region: false })),
      ...newIslands.map(i => ({ path: i.path, region: false })),
    ]
      .filter(c => isPrefix(c.path, redex))
      .sort((a, b) =>
        a.path.length === b.path.length
          ? Number(b.region) - Number(a.region)
          : b.path.length - a.path.length,
      )[0];
    const aggregated = controlling?.region === true;

    if (aggregated) {
      if (run === null) {
        const outermost = [...regions, ...newRegions]
          .filter(m => isPrefix(m.path, redex))
          .sort((a, b) => a.path.length - b.path.length)[0];
        run = { from: i, label: outermost?.label ?? '?' };
      }
    } else {
      flushRun(i);
      for (const caption of reveals) {
        frames.push({
          termIndex: i,
          glyphs: snapshot(),
          enter: { kind: 'reveal', from: i, to: i, caption },
        });
      }
    }

    values = values.flatMap(v =>
      forwardPaths(before, redex, v.path).map(path => ({ ...v, path })),
    );
    const trackedRegions = [
      ...regions.flatMap(m =>
        forwardPaths(before, redex, m.path).map(path => ({
          ...m,
          path,
          pre: m.path,
        })),
      ),
      ...newRegions,
    ];
    const trackedIslands = [
      ...islands.flatMap(p =>
        forwardPaths(before, redex, p).map(path => ({ path, pre: p })),
      ),
      ...newIslands,
    ];

    // A region and an island landing on the same path is a hand-over, and
    // the pre-step containment says which way: machinery that grew up onto
    // the island that held it claims the subterm (the operand was plumbing
    // after all); an island that emerges at the root of the machinery that
    // held it IS the machinery's delivered result (a selected branch), so
    // the region is spent and user code inside stays visible.
    const spentRegions = new Set<RegionMarker>();
    islands = trackedIslands
      .filter(island => {
        const rival = trackedRegions.find(m => samePath(m.path, island.path));
        if (rival === undefined) return true;
        if (isPrefix(rival.pre, island.pre)) {
          spentRegions.add(rival);
          return true;
        }
        return false;
      })
      .map(island => island.path);
    regions = trackedRegions
      .filter(m => !spentRegions.has(m))
      .map(m => ({ path: m.path, label: m.label, result: m.result }));

    if (!aggregated) {
      frames.push({
        termIndex: i + 1,
        glyphs: snapshot(),
        enter: { kind: 'beta', from: i, to: i + 1, caption: null },
      });
      collapseSettled(i + 1);
    }
  }

  flushRun(trace.steps.length);
  collapseSettled(trace.steps.length);
  return { frames };
}

/**
 * Peels one representation level off a consumed value glyph: an integer
 * opens as its pair of naturals (which become glyphs of their own), a
 * natural or boolean unfolds to raw structure. Returns the caption.
 */
function revealValue(
  marker: ValueMarker,
  before: Term,
  values: ValueMarker[],
  encoding: Encoding,
): string {
  const { glyph, path } = marker;
  if (glyph.kind === 'integer') {
    const sub = termAt(before, path);
    const pair = sub === null ? null : encoding.pairs.readPair(sub);
    if (pair !== null) {
      const first = encoding.naturals.readNatural(pair.first);
      const second = encoding.naturals.readNatural(pair.second);
      if (first !== null && second !== null) {
        values.push(
          {
            path: [...path, 'body', 'fn', 'arg'] as RedexPath,
            glyph: { kind: 'natural', label: String(first) },
            result: null,
          },
          {
            path: [...path, 'body', 'arg'] as RedexPath,
            glyph: { kind: 'natural', label: String(second) },
            result: null,
          },
        );
        return `integer ${glyph.label} opens as the pair ⟨${first}, ${second}⟩ encoding ${first} − ${second}`;
      }
    }
    return `integer ${glyph.label} unfolds`;
  }
  if (glyph.kind === 'natural') {
    return `natural ${glyph.label} unfolds to its Church numeral — f applied ${glyph.label} ${glyph.label === '1' ? 'time' : 'times'}`;
  }
  const first = glyph.label === 'true';
  return `${glyph.label} unfolds to λa. λb. ${first ? 'a' : 'b'} and selects the ${first ? 'first' : 'second'} branch`;
}

function samePath(a: RedexPath, b: RedexPath): boolean {
  return a.length === b.length && a.every((segment, i) => segment === b[i]);
}

function isPrefix(prefix: RedexPath, path: RedexPath): boolean {
  return (
    prefix.length <= path.length &&
    prefix.every((segment, i) => segment === path[i])
  );
}
