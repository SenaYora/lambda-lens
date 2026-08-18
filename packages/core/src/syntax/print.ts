import type { NamedTerm } from './named';

// Usual conventions: application is left-associative and binds tighter
// than λ; a λ body extends as far right as possible.
export function printTerm(term: NamedTerm): string {
  switch (term.kind) {
    case 'var':
      return term.name;
    case 'lam':
      return `λ${term.param}. ${printTerm(term.body)}`;
    case 'app': {
      const fn =
        term.fn.kind === 'lam' ? `(${printTerm(term.fn)})` : printTerm(term.fn);
      const arg =
        term.arg.kind === 'var'
          ? printTerm(term.arg)
          : `(${printTerm(term.arg)})`;
      return `${fn} ${arg}`;
    }
  }
}
