import { describe, expect, it } from 'vitest';
import { db, Comment, Reaction, eq } from '../../db/client.js';
import { addCommentHandler, addLoveHandler } from './index.js';

const validComment = {
  postSlug: 'test-post',
  name: 'Jane Doe',
  email: 'jane@example.com',
  message: 'So happy to see this update!',
  website: '',
  timestamp: String(Date.now() - 4000),
};

describe('addCommentHandler', () => {
  it('rejects when the honeypot field is filled', async () => {
    await expect(
      addCommentHandler({ ...validComment, website: 'http://spam.example' })
    ).rejects.toThrow('Spam detected.');
  });

  it('rejects submissions faster than 3 seconds', async () => {
    await expect(
      addCommentHandler({ ...validComment, timestamp: String(Date.now()) })
    ).rejects.toThrow('Submission too fast');
  });

  it.each(['', 'abc', '-1', '1abc'])('rejects a non-numeric timestamp %j', async (timestamp) => {
    await expect(addCommentHandler({ ...validComment, timestamp })).rejects.toThrow(
      'Submission too fast'
    );
  });

  it.each(['viagra', 'CIALIS', 'poker', 'casino'])(
    'rejects messages containing spam word "%s"',
    async (word) => {
      await expect(
        addCommentHandler({ ...validComment, message: `check out this ${word} deal` })
      ).rejects.toThrow('prohibited content');
    }
  );

  it('rejects curse words like "damn" even in a sincere comment', async () => {
    await expect(
      addCommentHandler({
        ...validComment,
        message: "I'm so damn glad he's okay, praise God.",
      })
    ).rejects.toThrow('prohibited content');
  });

  it('inserts a valid comment and strips HTML tags', async () => {
    const result = await addCommentHandler({
      ...validComment,
      email: 'strip-html@example.com',
      name: '<b>Jane</b>',
      message: '<em>Great</em> news!',
    });

    expect(result.name).toBe('Jane');
    expect(result.message).toBe('Great news!');

    // The returned row goes straight to the browser, so it must not carry the
    // email, even though the row itself stores one for rate limiting.
    expect(result).not.toHaveProperty('email');

    const [stored] = await db
      .select({ email: Comment.email, notifiedAt: Comment.notifiedAt })
      .from(Comment)
      .where(eq(Comment.id, result.id));
    expect(stored.email).toBe('strip-html@example.com');

    // Null queues the comment for the owners' alert email.
    expect(stored.notifiedAt).toBeNull();
    expect(result).not.toHaveProperty('notifiedAt');
  });

  it('rate-limits a second comment from the same email within 30 seconds', async () => {
    const email = 'rate-limited@example.com';
    await addCommentHandler({ ...validComment, email });

    await expect(addCommentHandler({ ...validComment, email })).rejects.toThrow(
      'wait before posting'
    );
  });

  it('rate-limits the same email typed with different capitals', async () => {
    await addCommentHandler({ ...validComment, email: 'Mixed-Case@example.com' });

    await expect(
      addCommentHandler({ ...validComment, email: 'MIXED-case@example.com' })
    ).rejects.toThrow('wait before posting');
  });
});

describe('addLoveHandler', () => {
  async function lovesFor(postSlug: string) {
    const rows = await db.select().from(Reaction).where(eq(Reaction.postSlug, postSlug));
    return rows;
  }

  it('creates a reaction row on the first love', async () => {
    const postSlug = 'love-test-first';
    const result = await addLoveHandler({ postSlug });

    // The count comes back from the action so the button needs no second read.
    expect(result.loves).toBe(1);

    const rows = await lovesFor(postSlug);
    expect(rows).toHaveLength(1);
    expect(rows[0].loves).toBe(1);
  });

  it('increments an existing reaction on subsequent loves', async () => {
    const postSlug = 'love-test-increment';
    await addLoveHandler({ postSlug });
    const result = await addLoveHandler({ postSlug });

    expect(result.loves).toBe(2);

    // Still one row - incremented, not duplicated.
    const rows = await lovesFor(postSlug);
    expect(rows).toHaveLength(1);
    expect(rows[0].loves).toBe(2);
  });
});
