# Feature: Comment alert emails

**From build-plan:** feature 22
**Build attempt:** 1
**Branch:** claude/peaceful-cannon-yyxb71

## Goal

Email John and Kara when readers comment, without an email per comment during a
burst. The first unsent comment opens a 15-minute window. Once it closes, one
email covers every unsent comment, grouped by post. A lone comment still gets
its own email, normally within about 20 minutes.

## In scope

- `Comment.notifiedAt` column, with every existing comment marked as sent.
- A Cloudflare cron trigger every 5 minutes, through a custom Worker entry.
- One alert email sent to every address in `COMMENT_ALERT_EMAILS`.
- Tests, and docs for the new secret and cron.

## Out of scope

- Weekly comment summary (undecided; would extend the Monday subscriber report).
- Alerts for love reactions, or emails to readers about replies.
- Changes to comment validation, spam checks, or the comment form and list.
- Moderation or reply links in the email; a settings UI.
- Changes to the subscriber report. It still goes to `REPORT_EMAIL` only.

## Build loop

`workflow.stepReview` is `feature`: build all steps, then stop for one review.
Checkpoint commits are disabled. The user approves all commits and merges.

## Build steps

- [ ] **1. Track what was sent.** Add `notifiedAt` to `Comment`, run
  `npm run db:generate`, and append the backfill `UPDATE` to the generated SQL.
  Export `lte` from `db/client.ts` and `src/test/db-client.ts`.
  *Done when:* the migration adds the column and marks existing rows as sent, a
  comment added through `addCommentHandler` has `notifiedAt` null, the action
  still does not return it, and `npm run test` passes.
- [ ] **2. Email template.** Add `emails/commentAlert.ts` using `renderEmail`,
  `escapeHtml`, and `button`.
  *Done when:* template tests cover one comment, several comments across posts,
  HTML in a name and message, line breaks, and an unknown post.
- [ ] **3. Window and send logic.** Add `src/lib/commentAlerts.ts`, with the
  sender, recipients, posts, and current time passed in.
  *Done when:* tests against the in-memory DB cover every case under Testing.
- [ ] **4. Run it on a schedule.** Add `src/worker.ts` with Astro's `fetch`
  handler plus `scheduled`. Set `main` and `triggers.crons` in `wrangler.jsonc`.
  Add `COMMENT_ALERT_EMAILS` to `worker-configuration.d.ts`.
  *Done when:* `npm run verify` passes, `dist/server/wrangler.json` contains the
  cron, and the built Worker both serves pages and API routes and runs its
  scheduled handler locally, including the `getCollection` title lookup.
- [ ] **5. Docs.** Record the secret, cron, and rollout order in `README.md`.
  *Done when:* the README matches the Rollout section below.

## Files / areas

- `db/schema.ts`, `db/client.ts`, `src/test/db-client.ts`, `drizzle/`
- `emails/commentAlert.ts`, `emails/templates.test.ts`
- `src/lib/commentAlerts.ts`, `src/lib/commentAlerts.test.ts`
- `src/actions/index.test.ts`
- `src/worker.ts`, `wrangler.jsonc`, `worker-configuration.d.ts`
- `README.md`

## Data / contracts

**Column:** `notifiedAt: integer('notifiedAt', { mode: 'timestamp' })`, nullable,
no default. Null means unsent. The migration ends with
`UPDATE Comment SET notifiedAt = unixepoch();` (seconds, matching Drizzle's
`timestamp` mode).

**Window:** send when the oldest unsent comment's `createdAt` is at least 15
minutes before now. The email then includes all unsent comments, even ones
posted seconds ago. The window does not extend when more comments arrive.

**Cron:** `*/5 * * * *`. Runs with nothing due send nothing and skip the content
lookup.

**Recipients:** Worker secret `COMMENT_ALERT_EMAILS`, comma-separated. Trim
entries and drop empties. One message goes to all addresses, so John and Kara
see each other in the `To` line. Addresses never go in the repository.

**Email:**

- From `EMAIL_FROM`. Subject is `1 new comment on Francis's updates` or
  `N new comments on Francis's updates`. It contains no reader-supplied text.
- Body groups comments by post, oldest first: post title, each commenter's name
  and message, and a button to `${SITE_URL}/blog/<post id>/`.
- Commenter email addresses are not included.
- Name and message are escaped with `escapeHtml`; message line breaks are kept.
- `postSlug` arrives from the browser unchecked. Use it only to look up a
  published post. With no match, show `Unknown post` and no link.

**Marking as sent:** after Resend accepts the email, set `notifiedAt` where
`id <= <highest id in the email>` and `notifiedAt` is null. Do not use an
`IN (...)` list: D1 allows 100 bound parameters per query, so a large burst
would send but never be marked, and would resend every 5 minutes.

**Failures:**

- Resend error, or missing `COMMENT_ALERT_EMAILS`: mark nothing and throw, so
  the run shows as failed in Cloudflare logs. The next run tries again.
- Email sent but marking fails: the next run sends a duplicate. Accepted, since
  a duplicate is better than a missed comment.
- Error messages must not contain commenter details or recipient addresses.
- Posting a comment never depends on the alert.

## Testing

Vitest, with a fake sender and a fixed `now`:

- No unsent comments: no send.
- Oldest unsent comment at 14:59 is held; at exactly 15:00 it sends.
- Several comments in one window produce one email, and all are marked.
- An already-sent comment is never included.
- A comment inserted while the email is sending stays unsent.
- More than 100 comments are sent once and all marked.
- A Resend error or empty recipient list throws and marks nothing.
- Recipient parsing handles spaces and trailing commas.

The scheduled handler and real email delivery are integration evidence, not unit
tests. No Browser tests command exists, so none are added.

## Rollout

The user runs these, in order:

1. Set the `COMMENT_ALERT_EMAILS` Worker secret with both addresses.
2. Apply the new migration to remote D1 **before** merging. The new code reads
   and writes `notifiedAt`, so deploying first breaks posting comments. The
   current code is unaffected by the extra column.
3. Merge. Workers Builds deploys the Worker and its cron, which can take up to
   15 minutes to start.
4. Post a test comment and confirm that both inboxes get the alert.

Comments posted between steps 2 and 3 are alerted after the deploy.

## Notes for the AI

- The adapter uses `config.main` when set, else its own entry, which exports
  `{ fetch: handle }`. Import `handle` from `@astrojs/cloudflare/handler`.
- `npm run cf-typegen` reads secret names from `.dev.vars`. Without that file it
  would drop the existing secrets, so check the diff or edit the type by hand.
- Do not start the user's dev server. Verify against a separate local preview of
  the built Worker, with a fake or absent Resend key.
- Do not run any `--remote` command or set secrets.
- Run `fallow audit` before any commit. New exports may need a real consumer.
- The branch is the one assigned to this cloud session, not the configured
  `feature/` prefix.
