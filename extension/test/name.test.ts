import { APP_NAME } from '@aftermate/core';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['../entrypoints/sidepanel/index.html', '../../web/index.html'])('%s carries the product’s name', (page) => {
  expect(readFileSync(new URL(page, import.meta.url), 'utf8')).toContain(`<title>${APP_NAME}</title>`);
});
