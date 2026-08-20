import { expect, test } from 'vitest';

import { parseJavaScript } from '../parse';

test('a valid program parses', () => {
  const result = parseJavaScript('const x = 1; x');
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.program.type).toBe('Program');
});

test('a syntax error becomes a parse-error diagnostic pointing at the error position', () => {
  const source = 'const x = ;';
  const result = parseJavaScript(source);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.kind).toBe('parse-error');
    expect(result.error.span.start).toBe(source.indexOf(';'));
    expect(result.error.span.end).toBe(source.indexOf(';') + 1);
  }
});

test('import is a syntax error because programs parse as scripts', () => {
  expect(parseJavaScript("import 'x'").ok).toBe(false);
});
