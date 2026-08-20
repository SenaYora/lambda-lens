import { describe, expect, it } from 'vitest';

import type { RedexPath, Term } from '@lambda-lens/core';
import {
  App,
  Lam,
  normalOrder,
  reduce,
  stepOnce,
  Var,
} from '@lambda-lens/core';

import { layoutTerm } from '../../layout';
import { inRedex, matchLayouts } from '../match';

const I = Lam('x', Var(0));
const K = Lam('x', 'y', Var(1));
const S = Lam('x', 'y', 'z', App(App(Var(2), Var(0)), App(Var(1), Var(0))));
const selfApply = Lam('x', App(Var(0), Var(0)));
const omega = App(selfApply, selfApply);
const Y = Lam(
  'f',
  App(
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
    Lam('x', App(Var(1), App(Var(0), Var(0)))),
  ),
);

function matchStep(before: Term, redex: RedexPath) {
  const step = stepOnce(before, normalOrder);
  if (step === null) throw new Error('expected a redex');
  expect(step.redex).toEqual(redex);
  return matchLayouts(layoutTerm(before), layoutTerm(step.after), step.redex);
}

describe('inRedex', () => {
  it('the root redex contains every id', () => {
    expect(inRedex('', [])).toBe(true);
    expect(inRedex('fn/body', [])).toBe(true);
  });

  it('matches the redex itself and its descendants, on segment boundaries', () => {
    expect(inRedex('body/arg', ['body', 'arg'])).toBe(true);
    expect(inRedex('body/arg/fn', ['body', 'arg'])).toBe(true);
    expect(inRedex('body', ['body', 'arg'])).toBe(false);
    expect(inRedex('body/fn', ['body', 'arg'])).toBe(false);
  });
});

describe('matchLayouts worked examples', () => {
  it('(λx.x) I — the argument slides into the single substitution site', () => {
    const { forward, backward } = matchStep(App(I, I), []);
    expect(forward).toEqual(
      new Map([
        ['', []],
        ['fn', []],
        ['fn/body', []],
        ['arg', ['']],
        ['arg/body', ['body']],
      ]),
    );
    expect(backward).toEqual(
      new Map([
        ['', 'arg'],
        ['body', 'arg/body'],
      ]),
    );
  });

  it('(λx.x x) I — the argument duplicates into both sites', () => {
    const { forward, backward } = matchStep(App(selfApply, I), []);
    expect(forward.get('arg')).toEqual(['fn', 'arg']);
    expect(forward.get('arg/body')).toEqual(['fn/body', 'arg/body']);
    expect(forward.get('fn/body')).toEqual(['']);
    expect(forward.get('')).toEqual([]);
    expect(forward.get('fn')).toEqual([]);
    expect(forward.get('fn/body/fn')).toEqual([]);
    expect(forward.get('fn/body/arg')).toEqual([]);
    expect(backward.get('fn')).toBe('arg');
    expect(backward.get('arg')).toBe('arg');
    expect(backward.get('')).toBe('fn/body');
  });

  it('(λx.λy.y) I — the unused argument vanishes', () => {
    const { forward } = matchStep(App(Lam('x', 'y', Var(0)), I), []);
    expect(forward.get('arg')).toEqual([]);
    expect(forward.get('arg/body')).toEqual([]);
    expect(forward.get('fn/body')).toEqual(['']);
    expect(forward.get('fn/body/body')).toEqual(['body']);
  });

  it('λf.f ((λx.x) f) — ids outside the redex are untouched', () => {
    const term = Lam('f', App(Var(0), App(I, Var(0))));
    const { forward, backward } = matchStep(term, ['body', 'arg']);
    expect(forward.get('')).toEqual(['']);
    expect(forward.get('body')).toEqual(['body']);
    expect(forward.get('body/fn')).toEqual(['body/fn']);
    expect(forward.get('body/arg')).toEqual([]);
    expect(forward.get('body/arg/fn')).toEqual([]);
    expect(forward.get('body/arg/fn/body')).toEqual([]);
    expect(forward.get('body/arg/arg')).toEqual(['body/arg']);
    expect(backward.get('body/arg')).toBe('body/arg/arg');
  });

  it('rejects layouts that do not differ by the given redex', () => {
    expect(() =>
      matchLayouts(layoutTerm(I), layoutTerm(App(I, I)), []),
    ).toThrow(/not in the before layout/);
  });
});

describe('matchLayouts invariants over reduction traces', () => {
  const traces: readonly [string, Term, number][] = [
    ['K I Ω discards the divergent argument', App(App(K, I), omega), 5],
    ['Ω steps to itself', omega, 3],
    ['Y unfolds', App(Y, I), 3],
    ['S K K I reduces to I', App(App(App(S, K), K), I), 10],
  ];

  it.each(traces)('%s', (_name, term, maxSteps) => {
    const { steps } = reduce(term, { maxSteps });
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      const before = layoutTerm(step.before);
      const after = layoutTerm(step.after);
      const { forward, backward } = matchLayouts(before, after, step.redex);

      expect([...forward.keys()].sort()).toEqual(
        before.primitives.map(p => p.id).sort(),
      );
      expect([...backward.keys()].sort()).toEqual(
        after.primitives.map(p => p.id).sort(),
      );
      for (const [from, targets] of forward) {
        for (const to of targets) {
          expect(backward.get(to)).toBe(from);
        }
        if (targets.length === 0) {
          expect(inRedex(from, step.redex)).toBe(true);
        }
        if (!inRedex(from, step.redex)) {
          expect(targets).toEqual([from]);
        }
      }
    }
  });
});
