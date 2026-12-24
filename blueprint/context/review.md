# Independent Review

**Status:** passed
**Target commit:** b60ba89301ffc8f527bc47df0edb52db70facfb0
**Base commit:** e16846696b7b20db71af4fe8033b4b499bca293d
**Base ref:** origin/main
**Spec hash:** 12fd5cc7cec6befa4e5b090089ebc6f0cd729073a0453a47cf8fab51cb9cae8d
**Prepared by:** claude
**Builder model:** withheld (session policy keeps model names out of the repository)
**Requested reviewer:** claude
**Requested model:** runtime default (exact model not known until reviewer starts)
**Requested execution:** automatic
**Requested at:** 2026-12-24T03:43:39Z
**Workflow:** regular
**Check required:** no
**Reviewer adapter:** claude
**Reviewer model:** withheld (session policy keeps model names out of the repository)
**Reviewer context:** fresh subagent
**Actual execution:** automatic
**Reviewed at:** 2026-12-24T03:47:02Z
**Scope:** current
**Lenses:** quality, security, performance, tests
**Verdict:** passed
**Check result:** not-required

## Handoff

Review the active spec and the complete `<base>..<target>` delta in a fresh
session or isolated subagent without the builder conversation. Run all Audit lenses from scratch.
Run Check when required above. Do not edit product code, accept findings, or
reuse the existing findings as the review scope.

## Commands

- `npx vitest run`: pass (12 files, 111 tests)
- `npx astro check`: pass (0 errors, 0 warnings, 10 hints)
- `npm run build`: pass
- `npx fallow audit --base origin/main --format json --quiet --explain --gate-marker agent`: pass
- `npm audit --omit=dev --audit-level=high`: fail (high advisory in `domutils`, through `astro` and `svgo`; the lockfile is unchanged by this delta)

The three steps of `npm run verify` were run separately, not through the combined script.

## Evidence

- `dist/server/wrangler.json` contains the `*/5 * * * *` cron.
- All four migrations applied to a scratch local D1. Seeded comments were marked as sent by migration 0003.
- The built Worker ran on a scratch port against a local fake email server, never the real one. The home page and `/api/version` answered 200, `/api/weekly-report` answered 200 with the new JSON, and `/api/subscriber-report` answered 404.
- Scheduled handler: an idle run sent nothing. A rejected send failed the run, marked nothing, and logged only the error code. The next run sent one email to both addresses with the real post title, escaped text, line breaks, and an unlinked `Unknown post` group, then marked both comments. A further run sent nothing.

## Findings

- F-30 [P2] open: new, no bound on the alert batch
- F-23 [P2] closed: repaired on main in 0d0f991 and re-reviewed
- F-24 [P3] and F-25 [P3] open: evidence updated
- F-13, F-14, F-15, F-26, F-29 [P3] open: unchanged

## Remaining risk

- The Workers Free CPU limit is not enforced locally, so production CPU time for a due run is unmeasured (see F-30).
- Real email delivery, the production cron, the remote migration, and the `COMMENT_ALERT_EMAILS` secret were not checked. The migration must be applied before merging, or posting comments breaks.
- The burst test uses libSQL, which does not have D1's 100-parameter limit, so it would not catch a return to an `IN (...)` list. The current code uses a range and is not affected.
- `npm audit` reports a high advisory in existing dependencies. It is outside this delta.
- The reviewer model is withheld by session policy, so the exact-model field of the contract is not met.
