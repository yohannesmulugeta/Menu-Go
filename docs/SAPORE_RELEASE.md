# Sapore release

Adds the owner-approved Italian editorial menu to the existing Cloudflare platform. The header contains the circular logo and normal menu navigation; no language selector, marketing hero, preview banners or source/dashboard/print links are shown. The 46 confirmed dishes, seven categories, ETB prices and VAT/service disclosure follow the supplied menu photographs.

No sample phone, address, hours, Wi-Fi, translations, variants or illustrative food photographs enter the publication. Five fasting-season notices remain. Existing restaurant configuration, publications, credentials, bindings, domains and routes remain unchanged.

## Validation

Run `node scripts/check-sapore.mjs` and `node scripts/prepare-sapore-release.mjs`, plus the existing shared-platform CI. The second script creates and verifies release SQL offline against the shared SQLite schema. It never connects to Cloudflare. The draft import uses strict inserts and stops if the Sapore ID/slug already exists. Do not rerun after a partial import without inspecting the rows. Publication checks the exact imported items and initial configuration.

## Existing production deployment

Deploy the existing Worker using `cloudflare/wrangler.platform-production.jsonc`; preserve DB, MEDIA, PRIVATE_OPERATIONS, environment, cron and Durable Object class. No gateway or DNS changes are required. The logo is a bundled public SVG at `/r/sapore/logo.svg`; a manager can later replace it through normal image controls.

Before importing, inspect existing restaurant counts and verify no ID `sapore-2026-11-30` or slug `sapore`. Review and execute generated `output/sapore/release/01-sapore-draft.sql` only in the existing production database. Verify seven categories and 46 exact items, then execute `02-sapore-publish.sql`. Confirm the public `/r/sapore` page, search, category filters, logo and English-only navigation. Recheck existing restaurant counts and public pages. Credentials are never copied from local fixtures.

Rollback: unpublish only the Sapore restaurant using the existing dashboard. The prior Worker version can be restored through Cloudflare deployments; retain the additive template release and Sapore draft for review.
