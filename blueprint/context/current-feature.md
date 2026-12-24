# Feature: Comment alert emails

**From build-plan:** feature 22
**Build attempt:** 1
**Branch:** claude/peaceful-cannon-yyxb71
**Status:** verified

## Goal

Email John and Kara when readers comment, without an email per comment during a
burst. The first unsent comment opens a 15-minute window. Once it closes, one
email covers every unsent comment, grouped by post. A lone comment still gets
its own email, normally within about 20 minutes.

Also turn the Monday subscriber report into a weekly site report that lists the
week's comments alongside new subscribers, and rename it everywhere to match.

## In scope

- `Comment.notifiedAt` column, with every existing comment marked as sent.
- A Cloudflare cron trigger every 5 minutes, through a custom Worker entry.
- One alert email sent to every address in `COMMENT_ALERT_EMAILS`.
- The week's comments in the Monday report, with its subject, files, route, and
  workflow renamed.
- Tests, and docs for the new secret and cron.

## Out of scope

- Love reactions in alerts or the weekly report (only a running total is stored), and
  emails to readers about replies.
- Changes to comment validation, spam checks, or the comment form and list.
- Moderation or reply links in the email; a settings UI.
- Changes to the weekly report's schedule or recipient. It still runs Mondays at
  13:00 UTC and goes to `REPORT_EMAIL`.

## Build loop

`workflow.stepReview` is `feature`: build all steps, then stop for one review.
Checkpoint commits are disabled. The user approves all commits and merges.

## Build steps

- [x] **1. Track what was sent.** Add `notifiedAt` to `Comment`, run
  `npm run db:generate`, and append the backfill `UPDATE` to the generated SQL.
  Export `lte` from `db/client.ts` and `src/test/db-client.ts`.
  *Done when:* the migration adds the column and marks existing rows as sent, a
  comment added through `addCommentHandler` has `notifiedAt` null, the action
  still does not return it, and `npm run test` passes.
- [x] **2. Email template.** Add `emails/commentAlert.ts` using `renderEmail`,
  `escapeHtml`, and `button`. Put the comments-by-post markup in
  `emails/commentList.ts` so the weekly report can reuse it.
  *Done when:* template tests cover one comment, several comments across posts,
  HTML in a name and message, line breaks, and an unknown post.
- [x] **3. Window and send logic.** Add `src/lib/commentAlerts.ts`, with the
  sender, recipients, posts, and current time passed in.
  *Done when:* tests against the in-memory DB cover every case under Testing.
- [x] **4. Run it on a schedule.** Add `src/worker.ts` with Astro's `fetch`
  handler plus `scheduled`. Set `main` and `triggers.crons` in `wrangler.jsonc`.
  Add `COMMENT_ALERT_EMAILS` to `worker-configuration.d.ts`.
  *Done when:* `npm run verify` passes, `dist/server/wrangler.json` contains the
  cron, and the built Worker both serves pages and API routes and runs its
  scheduled handler locally, including the `getCollection` title lookup.
- [x] **5. Weekly site report.** Use `git mv` for the renames under Data /
  contracts, update every reference, then add the week's comments to the email.
  *Done when:* the report tests pass with comments included, and no live code or
  workflow mentions `subscriberReport` or `subscriber-report`.
- [x] **6. Docs.** Record the secret, cron, weekly report, and rollout order in `README.md`.
  *Done when:* the README matches the Rollout section below.
- [x] **7. Bound the alert (F-30).** Cap an alert at 100 comments and cut
  `postSlug` to 200 characters in both emails' queries.
  *Done when:* tests show a backlog draining across runs and an oversized slug
  still alerting.

## Files / areas

- `db/schema.ts`, `db/client.ts`, `src/test/db-client.ts`, `drizzle/`
- `emails/commentAlert.ts`, `emails/templates.test.ts`
- `src/lib/commentAlerts.ts`, `src/lib/commentAlerts.test.ts`
- `src/actions/index.test.ts`
- `emails/commentList.ts`, `emails/weeklyReport.ts`, `src/lib/weeklyReport.ts`,
  `src/pages/api/weekly-report.ts`, their tests, and
  `.github/workflows/weekly-report.yml` (all but `commentList.ts` are renames)
- `src/worker.ts`, `wrangler.jsonc`, `worker-configuration.d.ts`
- `README.md`

## Data / contracts

**Column:** `notifiedAt: integer('notifiedAt', { mode: 'timestamp' })`, nullable,
no default. Null means unsent. The migration ends with
`UPDATE Comment SET notifiedAt = unixepoch();` (seconds, matching Drizzle's
`timestamp` mode).

**Window:** send when the oldest unsent comment's `createdAt` is at least 15
minutes before now. The email then includes all unsent comments, even ones
posted seconds ago, oldest first and up to 100 per email. Any past 100 go out on
the next run. The window does not extend when more comments arrive.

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

**Free plan:** the site is on Workers Free. The cron adds 288 invocations a day
against a 100,000 daily limit, and uses one of the account's 5 cron triggers.
Each run gets 10 ms of CPU, so idle runs do one small query and nothing else.
Load content and render before sending, then mark immediately after, so a run
that hits the CPU limit fails before the email goes out.

**Weekly site report:**

| Now | Renamed to |
| --- | --- |
| `emails/subscriberReport.ts` (`subscriberReportEmail`) | `emails/weeklyReport.ts` (`weeklyReportEmail`) |
| `src/lib/subscriberReport.ts` and test | `src/lib/weeklyReport.ts` and test |
| `src/pages/api/subscriber-report.ts` and `_` test | `src/pages/api/weekly-report.ts` and `_` test |
| `.github/workflows/subscriber-report.yml` | `.github/workflows/weekly-report.yml` |

- Workflow name: `Weekly site report`. `REPORT_SECRET`, `REPORT_EMAIL`, and the
  `x-report-secret` header keep their names, so no secrets change.
- Subject: `Weekly site report: 2 new subscribers, 5 new comments`, with correct
  singulars and zeros shown. The subscriber count still excludes churn.
- Body: the existing subscriber section, then comments grouped by post as in the
  alert, or `No new comments this week.` Commenter emails are not included.
- Comments are those with `createdAt` in the same 7-day window, whether or not
  they were already in an alert. The report never changes `notifiedAt`.
- Response JSON becomes `{ subscribers, comments, sent }`, replacing `count`.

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
- A backlog over 100 drains in batches of 100, each comment sent once.
- An oversized `postSlug` is cut to 200 characters and shows as `Unknown post`.
- A Resend error or empty recipient list throws and marks nothing.
- Recipient parsing handles spaces and trailing commas.

Weekly report: subject singulars, plurals, and zeros; comments inside and outside
the window; already-alerted comments still listed; the empty state; and the
existing secret, method, and send-failure cases under the new names.

The scheduled handler and real email delivery are integration evidence, not unit
tests. No Browser tests command exists, so none are added.

## Rollout

The user runs these, in order:

1. Set the `COMMENT_ALERT_EMAILS` Worker secret to the family address.
2. Apply the new migration to remote D1 **before** merging. The new code reads
   and writes `notifiedAt`, so deploying first breaks posting comments. The
   current code is unaffected by the extra column.
3. Merge. Workers Builds deploys the Worker and its cron, which can take up to
   15 minutes to start.
4. Post a test comment and confirm that the alert arrives.
5. Run the `Weekly site report` workflow by hand and check the email.

Avoid merging around 13:00 UTC on a Monday: the renamed workflow needs the new
route to be deployed.

Comments posted between steps 2 and 3 are alerted after the deploy.

## Notes for the AI

- The adapter uses `config.main` when set, else its own entry, which exports
  `{ fetch: handle }`. Import `handle` from `@astrojs/cloudflare/handler`.
- `npm run cf-typegen` reads secret names from `.dev.vars`. Without that file it
  would drop the existing secrets, so check the diff or edit the type by hand.
- `origin/main` has moved since this branch was cut, including changes to the
  comment action's bot checks. Merge it into this branch before step 1.
- Do not start the user's dev server. Verify against a separate local preview of
  the built Worker, with a fake or absent Resend key.
- Do not run any `--remote` command or set secrets.
- Run `fallow audit` before any commit. New exports may need a real consumer.
- The branch is the one assigned to this cloud session, not the configured
  `feature/` prefix.
