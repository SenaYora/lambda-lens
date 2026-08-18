import { expect, test } from 'vitest';

test('the package entry point resolves through its exports map', async () => {
  await expect(import('@lambda-lens/core')).resolves.toBeDefined();
});
