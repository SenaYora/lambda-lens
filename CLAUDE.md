# lambda-lens

## What this is

A visual tool for lambda calculus. Two capabilities, one engine:

1. **Modelize** — render any lambda term as a **Tromp diagram**.
2. **Transpile & animate** — translate real source code (JavaScript first) into
   lambda calculus, then animate its execution step by step as the diagram
   reduces.

## Why it exists

Lambda calculus is usually taught as text, where the mechanics of substitution
and binding stay invisible. Tromp diagrams make binding structure geometric.
Combining that with a transpiler from a language people already write means
someone can take their own function, watch it become a lambda term, and watch it
compute.

## Non-goals

- Not a general JavaScript engine or a spec-compliant interpreter.
- Not a performance-oriented reducer — clarity of the reduction trace beats
  speed.
- Not a proof assistant or type checker (the core is untyped).

## Scope

The JavaScript coverage grows through explicit tiers. Never silently expand past
the current tier — see @docs/scope.md.

## Layout

Monorepo. Each package has its own `CLAUDE.md` with rules specific to it, loaded
when you work in that directory.

| Package               | Responsibility                                                       |
| --------------------- | -------------------------------------------------------------------- |
| `packages/core`       | Term representation, parser, reduction engine. No rendering, no DOM. |
| `packages/diagram`    | Tromp diagram layout and SVG rendering. Pure geometry in, SVG out.   |
| `packages/transpiler` | Source language → lambda term. JavaScript first.                     |
| `packages/app`        | React application tying the three together.                          |

Dependency direction is strictly one-way: `app` → {`diagram`, `transpiler`} →
`core`. `core` depends on nothing. Never introduce a back-edge.

## Stack

- TypeScript, strict mode. No `any` in exported signatures.
- React for the app layer; SVG for diagrams (not Canvas — we want inspectable,
  animatable nodes).
- **npm** workspaces (not pnpm, not yarn), Vite, Vitest.

Formatting is Prettier with `@trivago/prettier-plugin-sort-imports`, configured
once at the root for every package. `npm run fmt` writes, `npm run fmt:check` is
the CI gate.

> Status: npm workspace, Prettier, ESLint, TypeScript, Vite and Vitest are set
> up at the root (`npm run lint` / `typecheck` / `test`). All four packages are
> scaffolded; `packages/app` is a Vite + React + SCSS shell (`npm run dev` at
> the root starts it) that doesn't consume the other packages yet. Its UI chrome
> is Radix Themes and its source pane is CodeMirror 6 — see
> `packages/app/CLAUDE.md`.
>
> Internal packages ship no build step: they export TypeScript source directly
> via their `exports` map, compiled on the fly by Vite/Vitest in the consumer.
> `tsc --noEmit` (extending root `tsconfig.base.json`) is the type gate. Add a
> build only if a package is ever published outside the workspace.

## Conventions

- Pure functions in `core`, `diagram`, `transpiler`. Side effects live in `app`.
- Every reduction rule and every encoding gets a unit test with a worked
  example.
- Prefer explicit data over clever abstraction — this codebase is meant to be
  read by people learning the subject.
