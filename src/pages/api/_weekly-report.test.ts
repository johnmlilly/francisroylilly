import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, Comment, Subscriber } from '../../../db/client.js';

const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(async (_email: unknown) => ({ data: { id: 'msg-1' }, error: null })),
}));

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

vi.mock('astro:content', () => ({
  getCollection: async () => [{ id: 'a-post', data: { title: 'A post' } }],
}));

import { ALL, POST } from './weekly-report.js';

const SECRET = 'test-report-secret';
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

function call(headers: Record<string, string> = {}) {
  const request = new Request('http://localhost/api/weekly-report', { method: 'POST', headers });
  return POST({ request } as Parameters<typeof POST>[0]);
}

const subscriber = (email: string, createdAt: Date) => ({
  email,
  firstName: 'Jane',
  lastName: 'Doe',
  token: email,
  createdAt,
});

const comment = (message: string, createdAt: Date, notifiedAt: Date | null = null) => ({
  postSlug: 'a-post',
  name: 'Sam',
  email: 'commenter@example.com',
  message,
  createdAt: createdAt.toISOString(),
  notifiedAt,
});

describe('POST /api/weekly-report', () => {
  beforeEach(async () => {
    process.env.REPORT_SECRET = SECRET;
    process.env.REPORT_EMAIL = 'owner@example.com';
    await db.delete(Subscriber);
    await db.delete(Comment);
    sendMock.mockClear();
  });

  it('rejects a missing or wrong secret with 401', async () => {
    expect((await call()).status).toBe(401);
    expect((await call({ 'x-report-secret': 'wrong' })).status).toBe(401);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects when no secret is configured', async () => {
    Reflect.deleteProperty(process.env, 'REPORT_SECRET');
    expect((await call({ 'x-report-secret': '' })).status).toBe(401);
  });

  it('answers 405 for other methods', async () => {
    const response = await ALL({} as Parameters<typeof ALL>[0]);
    expect(response.status).toBe(405);
  });

  it('errors when REPORT_EMAIL is not configured', async () => {
    Reflect.deleteProperty(process.env, 'REPORT_EMAIL');
    const response = await call({ 'x-report-secret': SECRET });
    expect(response.status).toBe(500);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('emails REPORT_EMAIL the subscribers and comments from the last 7 days', async () => {
    await db
      .insert(Subscriber)
      .values([subscriber('recent@example.com', daysAgo(1)), subscriber('old@example.com', daysAgo(8))]);
    await db
      .insert(Comment)
      .values([
        comment('Too old', daysAgo(8)),
        comment('Already alerted', daysAgo(2), daysAgo(2)),
        comment('Not alerted yet', daysAgo(0)),
      ]);

    const response = await call({ 'x-report-secret': SECRET });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ subscribers: 1, comments: 2, sent: true });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const args = sendMock.mock.calls[0][0] as { to: string; subject: string; html: string };
    expect(args.to).toBe('owner@example.com');
    expect(args.subject).toBe('Weekly site report: 1 new subscriber, 2 new comments');
    expect(args.html).toContain('recent@example.com');
    expect(args.html).not.toContain('old@example.com');
    expect(args.html).toContain('Already alerted');
    expect(args.html).toContain('Not alerted yet');
    expect(args.html).not.toContain('Too old');
    expect(args.html).not.toContain('commenter@example.com');

    // The report must not swallow a pending alert.
    const rows = await db.select().from(Comment).orderBy(Comment.id);
    expect(rows.map((row) => row.notifiedAt !== null)).toEqual([false, true, false]);
  });

  it('reports a send failure as a 502 without dropping the counts', async () => {
    await db.insert(Subscriber).values(subscriber('recent@example.com', daysAgo(1)));
    sendMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } } as never);

    const response = await call({ 'x-report-secret': SECRET });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ subscribers: 1, comments: 0, sent: false });
  });
});
