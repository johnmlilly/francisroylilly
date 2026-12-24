import type { APIRoute } from 'astro';
import { Resend } from 'resend';
import { db, Comment, Subscriber, gte } from '../../../db/client.js';
import { weeklyReportEmail } from '../../../emails/weeklyReport.js';
import { EMAIL_FROM } from '../../consts.js';
import { boundedPostSlug } from '../../lib/boundedPostSlug.js';
import { secretsMatch } from '../../lib/notify.js';
import { getPostTitles } from '../../lib/postTitles.js';
import { oneWeekBefore, selectNewSubscribers } from '../../lib/weeklyReport.js';

// Reads D1 per request; never prerender.
export const prerender = false;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Called by `.github/workflows/weekly-report.yml` on a weekly schedule.
 * Emails `REPORT_EMAIL` every subscriber (confirmed or not) who signed up in
 * the last 7 days, with name, email, subscribe date, and confirmation status,
 * plus every comment posted in the same window.
 */
export const POST: APIRoute = async ({ request }) => {
  if (!secretsMatch(request.headers.get('x-report-secret'), process.env.REPORT_SECRET)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const reportEmail = process.env.REPORT_EMAIL;
  if (!reportEmail) {
    return json({ error: 'REPORT_EMAIL is not configured' }, 500);
  }

  const now = new Date();
  const since = oneWeekBefore(now);
  const subscribers = selectNewSubscribers(await db.select().from(Subscriber), since, now);
  // createdAt is ISO 8601 text in UTC, so it compares in date order.
  const comments = await db
    .select({ postSlug: boundedPostSlug, name: Comment.name, message: Comment.message })
    .from(Comment)
    .where(gte(Comment.createdAt, since.toISOString()))
    .orderBy(Comment.id);

  const { subject, html } = weeklyReportEmail({
    subscribers,
    comments,
    postTitles: await getPostTitles(),
    periodStart: since,
    periodEnd: now,
  });
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({ from: EMAIL_FROM, to: reportEmail, subject, html });

  return json(
    { subscribers: subscribers.length, comments: comments.length, sent: !error },
    error ? 502 : 200
  );
};

export const ALL: APIRoute = () => json({ error: 'Method not allowed' }, 405);
