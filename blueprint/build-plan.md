# Build Plan

Shipped features are checked. Unchecked items are the roadmap, in priority
order (carried over from the former `context/current-feature.md` queue).
Run `/overview` to add tracking numbers, then `/feature` for the next unchecked item.

## Your features

Shipped (adopted from an existing codebase):

- [x] 1. **Site scaffold and base layout** - Astro 7, Tailwind v4, BaseLayout/BaseHead, Header with desktop nav + mobile hamburger, Footer
- [x] 2. **Homepage** - hero flip rotator, full "Francis's Story" section, Cards, React timeline island
- [x] 3. **Blog content collection** - `src/content/blog/` (md/mdx) with heroImage + galleryPhotos schema, photo grid in `BlogPost.astro`
- [x] 4. **Updates listing** - `/blog` with client-side search and date-range filter
- [x] 5. **Comments** - Astro Action `addComment` with honeypot, timing check, spam filter, 30s email rate limit; `/api/comments` route
- [x] 6. **Love reactions** - Astro Action `addLove`, `/api/reactions` route
- [x] 7. **Prayers and Support pages, RSS feed, sitemap**
- [x] 8. **Drizzle ORM on Turso** - replaced Astro DB
- [x] 9. **Cloudflare Workers hosting** - replaced Netlify; Workers Builds deploys on push to `main`
- [x] 10. **Vitest unit tests + GitHub Actions** - 17 tests over actions and API routes
- [x] 11. **CaringBridge migration** - all posts, photos (AVIF), 237 comments and reactions imported
- [x] 12. **Git-based CMS** - Pages CMS config with `isPublished` gating everywhere
- [x] 13. **Per-post social preview meta and prerendered blog posts in sitemap**
- [x] 14. **Notify subscribers of new blog posts** - `Subscriber` + `PostNotification` tables in a new Cloudflare D1 database, double opt-in with token confirm/unsubscribe (POST-only mutations), subscribe form on `/subscribe` (linked from footer and `/blog`) plus a site-wide popup, `/api/notify` triggered by a GitHub Actions workflow on push to `main`, HTML email via Resend. Full design: `blueprint/plans/notify-subscribers.md`.

Roadmap:

- [x] 15. **Migrate Turso to Cloudflare D1** - `drizzle-orm/d1` binding, keep libsql `:memory:` for Vitest, `db/migrate.ts`/`db/seed.ts` become `wrangler d1` commands
- [ ] 22. **Comment alert emails** - email John and Kara when readers comment. A first unsent comment opens a 15-minute window; one email covers everything posted in it, grouped by post. Cloudflare cron every 5 minutes, `notifiedAt` column on `Comment`, existing comments backfilled as sent. Also adds the week's comments to the Monday subscriber report and renames it to the weekly site report.
- [ ] 21. **Prayer map on `/prayers`** - Leaflet client-only island with Carto light raster tiles (attribution shown). Form: name, optional message (max 140 chars), city via Photon autocomplete, optional email that offers subscribing. Coordinates rounded to city level (~1km). Pins post immediately via an Astro Action reusing the comment spam guards; no user delete or edit, admin removes rows directly in D1. New `PrayerPin` table in D1. `leaflet.markercluster` clusters plus an "X people praying from Y countries" counter; `leaflet-gesture-handling` for two-finger pan on mobile. Launches empty.
- [ ] 16. **Playwright E2E smoke tests** - comment submission, love button, `/blog` listing (use `/tests browser`)
- [ ] 17. **Replace Lucide icons with astro-icon** - `src/components/Cards.astro`
- [ ] 18. **Streamline SEO with astro-seo** - per-page title/description/OG props instead of duplicated meta tags
- [ ] 19. **Loading animation for comments** - cue in `Comments.astro` during initial fetch and post-submit refresh, graceful failure fallback
- [ ] 20. **Remove unused `react-image-gallery` and `prop-types` dependencies** - legacy template leftovers, no imports in `src/`
