import { db, Comment, and, isNull, lte } from '../../db/client.js';
import { commentAlertEmail } from '../../emails/commentAlert.js';
import { EMAIL_FROM } from '../consts.js';
import { boundedPostSlug } from './boundedPostSlug.js';

const WINDOW_MS = 15 * 60 * 1000;
// Workers Free allows 10 ms of CPU per run. Without a cap, a spam flood could
// exceed that on every run and stop alerts until someone cleared it by hand.
const MAX_PER_EMAIL = 100;

/** Resend, narrowed to what sending an alert needs. */
export interface AlertSender {
  emails: {
    send(email: {
      from: string;
      to: string[];
      subject: string;
      html: string;
    }): Promise<{ error: { name: string } | null }>;
  };
}

interface CommentAlertOptions {
  /** Comma-separated addresses, as stored in `COMMENT_ALERT_EMAILS`. */
  recipients: string | undefined;
  createSender: () => AlertSender;
  loadPostTitles: () => Promise<ReadonlyMap<string, string>>;
  now: Date;
}

export function parseRecipients(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);
}

/**
 * Emails the owners the unsent comments once the oldest has waited out the
 * window, and returns how many were sent. Any past the cap go out next run. Throws without marking anything when
 * the email can't go out, so the next run tries again.
 */
export async function sendCommentAlerts({
  recipients,
  createSender,
  loadPostTitles,
  now,
}: CommentAlertOptions): Promise<number> {
  const unsent = await db
    .select({
      id: Comment.id,
      postSlug: boundedPostSlug,
      name: Comment.name,
      message: Comment.message,
      createdAt: Comment.createdAt,
    })
    .from(Comment)
    .where(isNull(Comment.notifiedAt))
    .orderBy(Comment.id)
    .limit(MAX_PER_EMAIL);

  const oldest = unsent.at(0);
  const newest = unsent.at(-1);
  if (!oldest || !newest || now.getTime() - Date.parse(oldest.createdAt) < WINDOW_MS) {
    return 0;
  }

  const to = parseRecipients(recipients);
  if (to.length === 0) {
    throw new Error('COMMENT_ALERT_EMAILS is not configured');
  }

  const { subject, html } = commentAlertEmail(unsent, await loadPostTitles());
  const { error } = await createSender().emails.send({ from: EMAIL_FROM, to, subject, html });
  if (error) {
    // Only the error code: Resend messages can quote recipient addresses.
    throw new Error(`Comment alert was not sent: ${error.name}`);
  }

  // A range, not a list of ids: D1 allows 100 bound parameters per query, and
  // anything posted while the email was sending has a higher id.
  await db
    .update(Comment)
    .set({ notifiedAt: now })
    .where(and(lte(Comment.id, newest.id), isNull(Comment.notifiedAt)));

  return unsent.length;
}
