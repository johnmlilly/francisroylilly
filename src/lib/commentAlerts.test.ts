import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, Comment, isNull } from '../../db/client.js';
import { parseRecipients, sendCommentAlerts, type AlertSender } from './commentAlerts.js';

const now = new Date('2026-12-24T12:00:00.000Z');
const minutesAgo = (minutes: number, extraMs = 0) =>
  new Date(now.getTime() - minutes * 60_000 + extraMs).toISOString();

const comment = (name: string, createdAt: string, notifiedAt: Date | null = null) => ({
  postSlug: 'a-post',
  name,
  email: 'reader@example.com',
  message: 'Praying for you',
  createdAt,
  notifiedAt,
});

const send = vi.fn<AlertSender['emails']['send']>();
const loadPostTitles = vi.fn(async () => new Map([['a-post', 'A post']]));

const run = (recipients: string | undefined = 'family@example.com') =>
  sendCommentAlerts({ recipients, createSender: () => ({ emails: { send } }), loadPostTitles, now });

const unsentNames = async () =>
  (await db.select({ name: Comment.name }).from(Comment).where(isNull(Comment.notifiedAt))).map(
    (row) => row.name
  );

beforeEach(async () => {
  await db.delete(Comment);
  send.mockReset().mockResolvedValue({ error: null });
  loadPostTitles.mockClear();
});

describe('parseRecipients', () => {
  it('trims addresses and drops empty entries', () => {
    expect(parseRecipients(' a@example.com, b@example.com ,, ')).toEqual([
      'a@example.com',
      'b@example.com',
    ]);
    expect(parseRecipients(undefined)).toEqual([]);
  });
});

describe('sendCommentAlerts', () => {
  it('does nothing when every comment has been sent', async () => {
    await db.insert(Comment).values(comment('Old', minutesAgo(60), now));

    expect(await run()).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect(loadPostTitles).not.toHaveBeenCalled();
  });

  it('holds a comment until the full 15 minutes have passed', async () => {
    await db.insert(Comment).values(comment('Jane', minutesAgo(15, 1000)));

    expect(await run()).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect(await unsentNames()).toEqual(['Jane']);
  });

  it('sends at exactly 15 minutes', async () => {
    await db.insert(Comment).values(comment('Jane', minutesAgo(15)));

    expect(await run()).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await unsentNames()).toEqual([]);
  });

  it('groups the window into one email and leaves out sent comments', async () => {
    await db
      .insert(Comment)
      .values([
        comment('Already Sent', minutesAgo(60), now),
        comment('Jane', minutesAgo(16)),
        comment('Sam', minutesAgo(0)),
      ]);

    expect(await run('a@example.com, b@example.com')).toBe(2);
    expect(send).toHaveBeenCalledTimes(1);
    const email = send.mock.calls[0][0];
    expect(email.to).toEqual(['a@example.com', 'b@example.com']);
    expect(email.html).toContain('Jane');
    expect(email.html).toContain('Sam');
    expect(email.html).not.toContain('Already Sent');
    expect(await unsentNames()).toEqual([]);

    expect(await run()).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('leaves a comment posted during the send for the next email', async () => {
    await db.insert(Comment).values(comment('Jane', minutesAgo(16)));
    send.mockImplementationOnce(async () => {
      await db.insert(Comment).values(comment('Late', minutesAgo(0)));
      return { error: null };
    });

    await run();
    expect(await unsentNames()).toEqual(['Late']);
  });

  it('sends a large backlog in batches of 100, oldest first', async () => {
    await db
      .insert(Comment)
      .values(Array.from({ length: 150 }, (_, i) => comment(`Reader ${i}`, minutesAgo(16))));

    expect(await run()).toBe(100);
    expect(send.mock.calls[0][0].subject).toContain('100 new comments');
    expect((await unsentNames())[0]).toBe('Reader 100');

    expect(await run()).toBe(50);
    expect(await run()).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(await unsentNames()).toEqual([]);
  });

  it('still alerts when a comment carries an oversized post slug', async () => {
    const lookup = vi.fn((_slug: string) => false);
    loadPostTitles.mockResolvedValueOnce(Object.assign(new Map<string, string>(), { has: lookup }));
    await db
      .insert(Comment)
      .values({ ...comment('Jane', minutesAgo(16)), postSlug: 'x'.repeat(100_000) });

    expect(await run()).toBe(1);
    expect(lookup.mock.calls[0][0]).toHaveLength(200);
    expect(send.mock.calls[0][0].html).toContain('Unknown post');
  });

  it('throws and marks nothing when Resend rejects the email', async () => {
    await db.insert(Comment).values(comment('Jane', minutesAgo(16)));
    send.mockResolvedValueOnce({ error: { name: 'rate_limit_exceeded' } });

    await expect(run()).rejects.toThrow('rate_limit_exceeded');
    expect(await unsentNames()).toEqual(['Jane']);
  });

  it('throws and marks nothing when no recipient is configured', async () => {
    await db.insert(Comment).values(comment('Jane', minutesAgo(16)));

    await expect(run(' , ')).rejects.toThrow('COMMENT_ALERT_EMAILS');
    expect(send).not.toHaveBeenCalled();
    expect(await unsentNames()).toEqual(['Jane']);
  });
});
