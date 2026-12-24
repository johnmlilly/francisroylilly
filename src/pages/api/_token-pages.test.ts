import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import { SITE_URL } from '../../consts.js';
import ConfirmPage from './confirm.astro';
import UnsubscribePage from './unsubscribe.astro';

const pages = [
  { path: '/api/confirm', Page: ConfirmPage },
  { path: '/api/unsubscribe', Page: UnsubscribePage },
];

const badBodies: { name: string; init: RequestInit }[] = [
  { name: 'no body', init: {} },
  { name: 'a JSON body', init: { headers: { 'Content-Type': 'application/json' }, body: '{}' } },
  {
    name: 'multipart without a boundary',
    init: { headers: { 'Content-Type': 'multipart/form-data' }, body: 'x' },
  },
];

describe.each(pages)('POST $path', ({ path, Page }) => {
  it.each(badBodies)('answers 400 instead of crashing on $name', async ({ init }) => {
    const container = await AstroContainer.create({
      astroConfig: { site: SITE_URL },
    });
    const request = new Request(`${SITE_URL}${path}`, { method: 'POST', ...init });

    const response = await container.renderToResponse(Page, { request });

    expect(response.status).toBe(400);
  });
});
