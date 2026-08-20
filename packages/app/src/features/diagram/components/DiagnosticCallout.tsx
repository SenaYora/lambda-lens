import {
  ExclamationTriangleIcon,
  InfoCircledIcon,
} from '@radix-ui/react-icons';
import { Callout } from '@radix-ui/themes';

import type { Diagnostic } from '@lambda-lens/transpiler';

type DiagnosticCalloutProps = {
  diagnostic: Diagnostic;
  source: string;
};

const describe = (diagnostic: Diagnostic): string => {
  switch (diagnostic.kind) {
    case 'parse-error':
      return diagnostic.message;
    case 'unsupported-construct':
      return `Not supported: ${diagnostic.construct}`;
    case 'unbound-identifier':
      return `Unbound identifier: ${diagnostic.name}`;
  }
};

const lineOf = (source: string, offset: number): number =>
  source.slice(0, offset).split('\n').length;

export const DiagnosticCallout = ({
  diagnostic,
  source,
}: DiagnosticCalloutProps) => {
  const unsupported = diagnostic.kind === 'unsupported-construct';

  return (
    <Callout.Root color={unsupported ? 'amber' : 'red'} role="status">
      <Callout.Icon>
        {unsupported ? <InfoCircledIcon /> : <ExclamationTriangleIcon />}
      </Callout.Icon>
      <Callout.Text>
        {describe(diagnostic)} (line {lineOf(source, diagnostic.span.start)})
      </Callout.Text>
    </Callout.Root>
  );
};
