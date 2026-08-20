# app — React application

The only package allowed to have side effects, state, and DOM concerns. It
composes `core`, `diagram`, and `transpiler`; it must not reimplement any of
their logic. If a computation feels like it belongs in a component, it probably
belongs in a package instead.

## Core interaction

The primary surface: source or lambda term on one side, diagram on the other,
transport controls between them.

- Step forward, step back, play, pause, scrub to an arbitrary step.
- Reduction is driven by the trace from `core` — the app never mutates terms
  itself.
- Because the trace is precomputed and reversible, scrubbing backward is a
  lookup, not a re-derivation. Do not rebuild state by replaying from step zero.
- While a step is highlighted, highlight the corresponding source range using
  the transpiler's provenance data.

## State

Cross-feature state is Redux Toolkit, laid out as ports and adapters in
`src/state/`:

- One folder per state domain (e.g. `state/source/`) holding its slice — pure
  reducers, actions, and colocated selectors. No React imports here.
- `store.ts` is the composition root; `hooks.ts` holds the typed
  `useAppDispatch` / `useAppSelector`.
- `state/index.ts` is the only import surface for components — features never
  reach into slice files or the store directly. Anything asynchronous later
  (transpile, reduce) enters as a thunk/listener behind that same surface.

State local to one feature stays in the component; only data another feature
reads belongs in a slice.

Keep the reduction trace immutable in state. The current step is an index into
it. Resist storing derived data — layouts are cheap to recompute and expensive
to keep in sync.

## Performance

Long traces are expected. Render only the current step's layout, and interpolate
to the neighboring one during animation. Don't precompute every layout up front.

Divergent terms hit the step budget rather than hanging. Surface "budget
exhausted" as a normal, explained outcome in the UI — non-termination is a real
and interesting property of a term, not a failure state.

## Structure and conventions

- Declare functions — React components especially — as arrow constants:
  `const SourceView = () => …`, not `function SourceView() …`.
- `src/` is organized by feature. Each feature lives in `features/<name>/` with
  a root component named `<Name>View` in `<Name>View.tsx` — the `View` suffix is
  the invariant across features. A feature may add `components/` and `hooks/`
  folders as it grows, and re-exports its public surface from `index.ts`;
  consumers import from the feature folder, never from files inside it.
- Cross-feature code stays at `src/` scope in shared folders: `hooks/` for
  shared hooks (e.g. `hooks/useSystemAppearance.ts`), `styles/` for global
  styles. `App.tsx` composes the features.

## Design system

UI chrome is **Radix Themes** (`@radix-ui/themes`) — layout and components come
from it (`Flex`, `Grid`, `Box`, `Heading`, `Switch`, `Select`, …), with `style`
props referencing Radix tokens for the few things layout props can't express
(borders, pane backgrounds). The only stylesheet is `src/styles/main.scss`:
global reset plus the `--tromp-*` aliases. The source pane is **CodeMirror 6**
via `@uiw/react-codemirror`.

Colors come from Radix's theme tokens (`--gray-*`, `--accent-*`, …), which
already carry light and dark values; the diagram's `--tromp-*` variables are
aliased to them once in `src/styles/main.scss`. Never hardcode a hex value in
the app.

## Accessibility and theming

Appearance follows the system light/dark preference (`useSystemAppearance`) and
feeds the Radix `Theme` and the editor theme from one value. The diagram is the
content, so it needs a text alternative: expose the current term in readable
notation alongside the visual.
