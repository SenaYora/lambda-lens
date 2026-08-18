import type { Term } from '../term';
import { normalOrder } from './normal-order';
import type { ReductionStep } from './step';
import { stepOnce } from './step';
import type { Strategy } from './strategy';

export type ReductionOutcome = 'normal-form' | 'budget-exhausted';

export interface ReduceOptions {
  /** Hard cap on steps. Divergence is normal, so every caller must pick one. */
  readonly maxSteps: number;
  /** Defaults to normalOrder. */
  readonly strategy?: Strategy;
}

export interface ReductionTrace {
  readonly steps: readonly ReductionStep[];
  readonly outcome: ReductionOutcome;
  /** The last term reached; the input itself when steps is empty. */
  readonly result: Term;
}

export function reduce(term: Term, options: ReduceOptions): ReductionTrace {
  const strategy = options.strategy ?? normalOrder;
  const steps: ReductionStep[] = [];
  let current = term;
  while (steps.length < options.maxSteps) {
    const step = stepOnce(current, strategy);
    if (step === null) {
      return { steps, outcome: 'normal-form', result: current };
    }
    steps.push(step);
    current = step.after;
  }
  // The budget may run out exactly on the last needed step.
  return {
    steps,
    outcome:
      strategy.findRedex(current) === null ? 'normal-form' : 'budget-exhausted',
    result: current,
  };
}
