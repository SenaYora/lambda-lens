import { shift } from '../../reduction';
import { App, Lam, type Term, Var } from '../../term';

// Self-application encoding (Abadi–Cardelli's untyped ς-calculus, read
// through Church tuples): an object is the selector tuple of its
// pre-methods, λs. s m₀ … m_{w−1}, where every slot is a pre-method
// λself. body. Invocation extracts a slot and passes the object to it —
// o.i = o selᵢ o — so `self` is bound at call time, with no fixed-point
// combinator in the object, and UPDATE gets late binding for free: a
// method invoked after an update receives the updated object. A plain
// data field is just a pre-method that ignores self. Slots are
// positional and width is a transpile-time fact — field names never
// reach the calculus, and every selector is built for one width.

function assertSlot(index: number, width: number): void {
  const valid =
    Number.isInteger(index) &&
    Number.isInteger(width) &&
    index >= 0 &&
    index < width;
  if (!valid) {
    // Slots are transpile-time facts; a bad one is a caller bug.
    throw new Error(
      `slot ${index} of width ${width}: expected 0 ≤ index < width`,
    );
  }
}

/** λm₀ … m_{w−1}. mᵢ — the width-w selector for slot i. */
export function selector(index: number, width: number): Term {
  assertSlot(index, width);
  let result: Term = Var(width - 1 - index);
  for (let slot = width - 1; slot >= 0; slot--) {
    result = Lam(`m${slot}`, result);
  }
  return result;
}

/**
 * Wraps a plain value as the pre-method λ_. v that ignores self — in the
 * ς-calculus a field IS a method, which keeps invocation uniform across
 * slots. The value moves under the self binder, so its free indices
 * shift up by one.
 */
export function field(value: Term): Term {
  return Lam('_', shift(value, 1));
}

/**
 * Builds the object VALUE λs. s m₀ … m_{w−1} directly — no reduction
 * steps spent. The pre-methods move under the selector binder, so their
 * free indices shift up by one. fromMethods([]) is λs. s, the empty
 * object: same term as IDENTITY, harmless because no selector exists to
 * ask it anything.
 */
export function fromMethods(preMethods: readonly Term[]): Term {
  const spine = preMethods.reduce<Term>(
    (fn, preMethod) => App(fn, shift(preMethod, 1)),
    Var(0),
  );
  return Lam('s', spine);
}

/**
 * INVOKE i w = λo. o selᵢ o — the self-application: extract slot i and
 * hand the whole object to it as self. One term serves fields and
 * methods alike; on a field the constant pre-method discards the second
 * o without reducing it (normal order).
 */
export function invoke(index: number, width: number): Term {
  return Lam('o', App(Var(0), selector(index, width), Var(0)));
}

/**
 * UPDATE i w = λo m s. s (o sel₀) … m … (o sel_{w−1}) — functional slot
 * replacement: rebuild the tuple, extracting every kept pre-method from
 * the old object unreduced and dropping m into slot i. Because invoke
 * passes self at call time, a method kept through the update sees the
 * NEW object — late binding without a fixed point.
 */
export function update(index: number, width: number): Term {
  assertSlot(index, width);
  let spine: Term = Var(0);
  for (let slot = 0; slot < width; slot++) {
    spine = App(
      spine,
      slot === index ? Var(1) : App(Var(2), selector(slot, width)),
    );
  }
  return Lam('o', 'm', 's', spine);
}

/** True iff the term references the binder `target` steps above it. */
function mentionsIndex(term: Term, target: number): boolean {
  switch (term.kind) {
    case 'var':
      return term.index === target;
    case 'lam':
      return mentionsIndex(term.body, target + 1);
    case 'app':
      return mentionsIndex(term.fn, target) || mentionsIndex(term.arg, target);
  }
}

/**
 * Display-time narrowing: recognize an already-reduced term as an object
 * value λs. s m₀ … m_{w−1}, or null. Purely structural — it never
 * reduces.
 *
 * Pre-methods come back as Terms, self binder still on — nested
 * narrowing composes at the display layer, which can strip a λ_. v it
 * recognizes as a field. A pre-method that mentions the selector s is
 * rejected — it could not be moved out from under the binder. The shape
 * overlaps the narrower recognizers by design: a width-2 object IS a
 * pair, and IDENTITY reads back as the empty object.
 */
export function readObject(term: Term): readonly Term[] | null {
  if (term.kind !== 'lam') return null;
  const preMethods: Term[] = [];
  let spine = term.body;
  while (spine.kind === 'app') {
    if (mentionsIndex(spine.arg, 0)) return null;
    // Safe to shift back down: the pre-method never references the selector.
    preMethods.unshift(shift(spine.arg, -1));
    spine = spine.fn;
  }
  return spine.kind === 'var' && spine.index === 0 ? preMethods : null;
}
