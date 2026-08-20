import type { SourceSpan } from '../provenance';

export interface ParseError {
  readonly kind: 'parse-error';
  readonly message: string;
  readonly span: SourceSpan;
}

export interface UnsupportedConstruct {
  readonly kind: 'unsupported-construct';
  readonly construct: string;
  readonly span: SourceSpan;
}

export interface UnboundIdentifier {
  readonly kind: 'unbound-identifier';
  readonly name: string;
  readonly span: SourceSpan;
}

export type Diagnostic = ParseError | UnsupportedConstruct | UnboundIdentifier;

export class UnsupportedConstructError extends Error {
  constructor(
    readonly construct: string,
    readonly span: SourceSpan,
  ) {
    super(`Unsupported construct: ${construct}`);
    this.name = 'UnsupportedConstructError';
  }
}
