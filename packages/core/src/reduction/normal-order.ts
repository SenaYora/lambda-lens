import type { Term } from '../term';
import type { RedexPath } from './path';
import type { Strategy } from './strategy';

// Leftmost-outermost. It reaches the normal form whenever one exists
// (standardization theorem), which is why it is the default strategy.
export const normalOrder: Strategy = {
  name: 'normal-order',
  findRedex,
};

function findRedex(term: Term): RedexPath | null {
  switch (term.kind) {
    case 'var':
      return null;
    case 'lam': {
      const inBody = findRedex(term.body);
      return inBody === null ? null : ['body', ...inBody];
    }
    case 'app': {
      // Outermost wins: the whole application is a redex before anything
      // inside it — this is what discards a divergent unused argument.
      if (term.fn.kind === 'lam') return [];
      const inFn = findRedex(term.fn);
      if (inFn !== null) return ['fn', ...inFn];
      const inArg = findRedex(term.arg);
      return inArg === null ? null : ['arg', ...inArg];
    }
  }
}
