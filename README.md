# Francis Roy Lilly

Personal site for Francis Lilly, documenting his journey after a severe brain
injury (HIE) at birth. Permanent, ad-free replacement for CaringBridge: the
full story, past updates migrated with photos, and new updates posted the
same way.

Live at [francisroylilly.com](https://francisroylilly.com).

## What it does

- **Homepage** - hero photo rotator, Francis's story, a React timeline of posts
- **Updates** (`/blog`) - reverse-chronological list with search and date filter; each post has a photo gallery, comments, a love button, and a share button
- **Subscriptions** - double opt-in email notifications for new posts, with token confirm/unsubscribe links (see [`blueprint/references/subscription-flow.md`](blueprint/references/subscription-flow.md) for the full flow)
- **Prayers and Support pages, RSS feed, sitemap**
- Content is authored through a git-based CMS ([Pages CMS](https://pagescms.org/)) against `src/content/blog/`, not through the app

## Tech stack

| Category | Choice |
| --- | --- |
| Framework | [Astro 7](https://astro.build) - `output: 'static'` with on-demand API routes |
| Language | TypeScript (strict) |
| UI | Tailwind CSS v4 (CSS-first config) + React 19 islands |
| Database | Drizzle ORM against Cloudflare D1 |
| Email | [Resend](https://resend.com) |
| Testing | Vitest; GitHub Actions runs tests + build on PRs |
| Hosting | Cloudflare Workers (`@astrojs/cloudflare`); DNS on Cloudflare |

One Cloudflare D1 database (binding `DB`) holds `Comment`,
`Reaction`, `Subscriber`, and `PostNotification`. Vitest swaps in an in-memory
libSQL database with the same schema.

## Project structure

```text
├── db/                  # Drizzle schema and D1 client
├── drizzle/              # generated SQL migrations
├── emails/                # Resend email templates
├── src/
│   ├── actions/            # Astro Actions (comments, reactions, subscribe)
│   ├── components/
│   ├── content/blog/       # blog posts (md/mdx)
│   ├── layouts/
│   ├── lib/                 # pure logic behind the API routes
│   └── pages/
│       └── api/              # on-demand routes (confirm, unsubscribe, notify, ...)
├── blueprint/              # project plans, standards, and history (AI Blueprint workflow)
├── astro.config.mjs
└── wrangler.jsonc
```

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Local dev server at `localhost:4321` (workerd via the Cloudflare Vite plugin) |
| `npm run build` | Production build |
| `npm run preview` | Preview the built worker locally |
| `npm run test` | Run the Vitest suite |
| `npm run db:generate` | Generate a SQL migration in `drizzle/` from `db/schema.ts` |
| `npm run db:seed` | Load `db/seed.sql` into the local D1 database |
| `npm run deploy` | Manual deploy escape hatch |

Normal deploys run automatically via Cloudflare Workers Builds on push to
`main`.

## Owner emails

| Email | When | Goes to (Worker secret) |
| --- | --- | --- |
| Comment alert | One email per 15-minute window of new comments, up to 100; the rest follow 5 minutes later. A Cloudflare cron trigger in `wrangler.jsonc` checks every 5 minutes (`src/worker.ts`). | `COMMENT_ALERT_EMAILS` (comma-separated) |
| Weekly site report | New subscribers and comments, Mondays at 13:00 UTC, from `.github/workflows/weekly-report.yml` | `REPORT_EMAIL` |

`Comment.notifiedAt` is null until a comment has been in an alert. If a send
fails, the comment stays unsent and the next run tries again.

First rollout of comment alerts, in this order:

1. Set the secret: `npx wrangler secret put COMMENT_ALERT_EMAILS`
2. Migrate **before** merging, or posting comments breaks:
   `npx wrangler d1 execute francisroylilly --remote --file=drizzle/0003_violet_yellowjacket.sql`
3. Merge to `main`. The cron can take up to 15 minutes to start after the deploy.
4. Post a test comment and check that the alert arrives.
5. Run the `Weekly site report` workflow by hand and check the email.

Run the migration only once: a second run fails on the existing column.

## Contributing

Work here follows the [AI Blueprint](https://ai-blueprint.dev) workflow: plans
and standards live under `blueprint/`, and `AGENTS.md` is the entry point for
project conventions and commands.
