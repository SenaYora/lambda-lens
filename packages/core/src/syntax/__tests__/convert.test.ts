import { expect, test } from 'vitest';

import { alphaEquivalent, App, Lam, Var } from '../../term';
import { toDeBruijn, toNamed } from '../convert';
import { NamedApp, NamedLam, NamedVar } from '../named';

test('identity converts to de Bruijn and back unchanged', () => {
  const named = NamedLam('x', NamedVar('x'));
  const db = toDeBruijn(named);
  expect(db).toEqual({ ok: true, term: Lam('x', Var(0)) });
  if (!db.ok) return;
  expect(toNamed(db.term)).toEqual({ ok: true, term: named });
});

// Church two: λf. λx. f (f x) = λ. λ. 1 (1 0) — index 1 is f, index 0 is x.
test('Church two round-trips through de Bruijn form', () => {
  const named = NamedLam(
    'f',
    NamedLam(
      'x',
      NamedApp(NamedVar('f'), NamedApp(NamedVar('f'), NamedVar('x'))),
    ),
  );
  const db = toDeBruijn(named);
  expect(db).toEqual({
    ok: true,
    term: Lam('f', Lam('x', App(Var(1), App(Var(1), Var(0))))),
  });
  if (!db.ok) return;
  expect(toNamed(db.term)).toEqual({ ok: true, term: named });
});

test('shadowed binders resolve to the nearest one and keep their name', () => {
  const named = NamedLam('x', NamedLam('x', NamedVar('x')));
  const db = toDeBruijn(named);
  expect(db).toEqual({
    ok: true,
    term: Lam('x', Lam('x', Var(0))),
  });
  if (!db.ok) return;
  expect(toNamed(db.term)).toEqual({ ok: true, term: named });
});

// λ. λ. 1 refers to the OUTER binder; reusing the hint x for both would
// silently rebind it, so the inner binder must be renamed.
test('toNamed renames a binder whose hint would capture an outer variable', () => {
  const db = Lam('x', Lam('x', Var(1)));
  const named = toNamed(db);
  expect(named).toEqual({
    ok: true,
    term: NamedLam('x', NamedLam("x'", NamedVar('x'))),
  });
  if (!named.ok) return;
  // The rename sticks as the hint, so the round trip holds up to alpha.
  const back = toDeBruijn(named.term);
  expect(back.ok && alphaEquivalent(back.term, db)).toBe(true);
});

test('a variable bound by neither a lambda nor freeNames is an error', () => {
  expect(toDeBruijn(NamedVar('y'))).toEqual({
    ok: false,
    error: { kind: 'unbound-variable', name: 'y' },
  });
});

test('free variables resolve through freeNames, in both directions', () => {
  const named = NamedLam('x', NamedApp(NamedVar('x'), NamedVar('y')));
  const db = toDeBruijn(named, ['y']);
  // y sits right past the single enclosing binder: index 1.
  expect(db).toEqual({
    ok: true,
    term: Lam('x', App(Var(0), Var(1))),
  });
  if (!db.ok) return;
  expect(toNamed(db.term, ['y'])).toEqual({ ok: true, term: named });
});

test('an index past every binder and freeNames is an error', () => {
  expect(toNamed(Var(2), ['y'])).toEqual({
    ok: false,
    error: { kind: 'unbound-index', index: 2 },
  });
});
