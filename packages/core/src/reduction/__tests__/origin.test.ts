import { describe, expect, it } from 'vitest';

import { App, Lam, Var } from '../../term';
import { forwardPaths, substitutionSites } from '../origin';
import type { RedexPath } from '../path';

// (λx. x x) N — the argument is duplicated.
const duplicating = App(Lam('x', App(Var(0), Var(0))), Lam('n', Var(0)));

// (λx. λy. y) N — the argument is erased.
const erasing = App(Lam('x', Lam('y', Var(0))), Lam('n', Var(0)));

describe('substitutionSites', () => {
  it('finds every occurrence bound by the contracted binder', () => {
    const body = App(Var(0), Lam('y', App(Var(1), Var(0))));
    expect(substitutionSites(body)).toEqual([['fn'], ['arg', 'body', 'fn']]);
  });

  it('ignores occurrences bound deeper', () => {
    expect(substitutionSites(Lam('y', Var(0)))).toEqual([]);
  });
});

describe('forwardPaths', () => {
  it('keeps paths outside the redex in place', () => {
    const term = App(Lam('f', duplicating), Var(9));
    const path: RedexPath = ['arg'];
    expect(forwardPaths(term, ['fn', 'body'], path)).toEqual([['arg']]);
  });

  it('keeps a strict prefix of the redex in place', () => {
    const term = Lam('z', duplicating);
    expect(forwardPaths(term, ['body'], [])).toEqual([[]]);
  });

  it('maps the redex itself to the contractum root', () => {
    expect(forwardPaths(duplicating, [], [])).toEqual([[]]);
  });

  it('dissolves the contracted lambda', () => {
    expect(forwardPaths(duplicating, [], ['fn'])).toEqual([]);
  });

  it('maps body paths past the dissolved binder', () => {
    // (λx. λy. y) N: the inner lambda's body is untouched by substitution.
    expect(forwardPaths(erasing, [], ['fn', 'body', 'body'])).toEqual([
      ['body'],
    ]);
    // The body root becomes the contractum root.
    expect(forwardPaths(duplicating, [], ['fn', 'body'])).toEqual([[]]);
  });

  it('dissolves a replaced variable occurrence', () => {
    expect(forwardPaths(duplicating, [], ['fn', 'body', 'arg'])).toEqual([]);
  });

  it('copies the argument to every substitution site', () => {
    expect(forwardPaths(duplicating, [], ['arg'])).toEqual([['fn'], ['arg']]);
    expect(forwardPaths(duplicating, [], ['arg', 'body'])).toEqual([
      ['fn', 'body'],
      ['arg', 'body'],
    ]);
  });

  it('erases an unused argument', () => {
    expect(forwardPaths(erasing, [], ['arg'])).toEqual([]);
  });
});
