import type { Term } from '../term';
import type { RedexPath } from './path';

/** Picks which redex to contract next; the engine applies it. */
export interface Strategy {
  readonly name: string;
  /** Path to the next redex, or null when this strategy sees none. */
  findRedex(term: Term): RedexPath | null;
}
