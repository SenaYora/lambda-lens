import { describe, expect, it } from 'vitest';

import type { RedexPath } from '@lambda-lens/core';
import { App, Lam, termAt, Var } from '@lambda-lens/core';

import { idFromPath, pathFromId } from '../ids';
import { layoutTerm } from '../layout';

describe('idFromPath / pathFromId', () => {
  it('the root is the empty id', () => {
    expect(idFromPath([])).toBe('');
    expect(pathFromId('')).toEqual([]);
  });

  it('round-trips every path', () => {
    const paths: readonly RedexPath[] = [
      ['body'],
      ['fn', 'arg'],
      ['body', 'body', 'fn', 'arg', 'body'],
    ];
    for (const path of paths) {
      expect(pathFromId(idFromPath(path))).toEqual(path);
    }
  });

  it('rejects ids that are not term paths', () => {
    expect(() => pathFromId('body/left')).toThrow(/not a term path id/);
    expect(() => pathFromId('/')).toThrow(/not a term path id/);
  });

  it('every layout id resolves to the subterm it was laid out from', () => {
    const kinds = { binder: 'lam', var: 'var', app: 'app' } as const;
    const Y = Lam(
      'f',
      App(
        Lam('x', App(Var(1), App(Var(0), Var(0)))),
        Lam('x', App(Var(1), App(Var(0), Var(0)))),
      ),
    );
    for (const p of layoutTerm(Y).primitives) {
      if (p.kind === 'glyph') continue;
      expect(termAt(Y, pathFromId(p.id))?.kind).toBe(kinds[p.kind]);
    }
  });
});
