# 006: Static export, with a Worker for the enquiry endpoint only

Status: **accepted, 28 December 2026**. Chosen by the owner. Replaces the
OpenNext adapter and the stop rule for page views in ADR 004, Cache Components
in ADR 001, and the start-up check in ADR 002. Cloudflare Workers, free plan,
stays the host. Number 005 is kept for analytics and consent (Brief 21).

## Context

The site is fixed pages and one endpoint, `POST /api/enquiry`, which checks a
form and sends an email.

Under OpenNext, every page view ran the Worker, even though the HTML had been
made at build time. ADR 004 measured a median of 7.5 to 8 ms of CPU time per
page view, with a slow group of 50 to 364 ms. The free plan allows 10 ms, and
ADR 004's own rule was to move to a paid plan above 8 ms. That was with a
homepage of one heading.

Brief 2 says "Do not work around a limit with architecture". This does not try
to get more out of the limited product. It stops running code for pages that
need none.

## Decision

1. `next build` writes the whole site to `out/` as files (`output: "export"`).
2. Cloudflare serves those files without running any code. This is what the
   product is for: "Requests to static assets are free and unlimited."
3. One Worker, `worker/index.ts`, runs for one path, `/api/enquiry`
   (`run_worker_first` in `wrangler.jsonc`). It calls the handler the site
   already had.
4. The OpenNext adapter is removed.
5. Links do not prefetch (fetch the next page before a click). See below.

Nothing under `src/` mentions Cloudflare. The files in `out/` work on any
static host, and the handler takes a standard `Request` and returns a standard
`Response`.

## Options considered

| Option                                        | Page views run code? | Result                                                              |
| --------------------------------------------- | -------------------- | ------------------------------------------------------------------- |
| A. Stay on OpenNext                           | Yes                  | Rejected: at the stop rule with an almost empty homepage            |
| **B. Static export and an endpoint Worker**   | No                   | **Chosen**                                                          |
| C. OpenNext, with its HTML copied into assets | No                   | Rejected: not a documented setup, and it breaks links between pages |
| D. Another free host                          | Depends              | Rejected: none is better                                            |

**C** fails because Next.js asks for `/contact` in two ways: a browser wants
HTML, and a link wants page data, marked by a request header. Static assets are
chosen by address only, so both would get HTML. Next.js documents that this
"breaks client-side navigation, causing browser navigations instead". A static
export uses separate addresses (`/contact` and `/contact.txt`), so it works.

**D:** Vercel's free plan is "for your personal or non-commercial use". GitHub
Pages is not allowed as "a free web-hosting service to run your online
business" and cannot run the endpoint. Netlify's free plan limits how often the
site can be deployed.

## What changes

| Before                                               | Now                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Cache Components and Partial Prefetching on          | Off. Next.js: "not yet supported with static exports"                                        |
| Next.js kept a page's state when following a link    | `kept-enquiry.ts` keeps typed text, and an enquiry being sent, in memory                     |
| `route.ts` was the endpoint                          | An export cannot contain one. `route.server.ts` is for `pnpm dev`, the Worker for Cloudflare |
| Every page returned 500 if the environment was wrong | Pages load. Enquiries are refused (503), and `GET /api/enquiry` answers 503 instead of 204   |
| End-to-end tests used `next start`                   | They use `wrangler dev`: the files and Worker that are deployed, in Cloudflare's own runtime |
| `next.config.ts` could set headers and redirects     | It cannot. Headers are in `public/_headers`                                                  |
| `next/image` could resize images on a server         | It cannot. Images are sized before the build (Brief 8)                                       |
| `pnpm run deploy` refused if a `.env*` file existed  | The check is gone, because no values from those files end up in the build (see Evidence)     |

## Links do not prefetch

Next.js 16.5.3 is the patched version this site needs, but it has a bug. With
a static export, if a prefetch fails while the visitor follows that link, the
new page can stay blank: the address changes, `<main>` is empty and nothing
recovers.

Measured in Chromium with simulated failures:

| Version and setting            | Blank pages |
| ------------------------------ | ----------- |
| 16.5.2 and 16.5.3, prefetching | 80 of 240   |
| 16.4.6, prefetching            | 0 of 120    |
| 16.5.3, no prefetching         | 0 of 120    |

One third depends on timing. The page is blank every time the list of the
page's parts (`__next._tree.txt`) arrives and the content after it fails.
`tests/e2e/hosting.spec.ts` recreates exactly that: with prefetching on it
fails 10 times out of 10, and without it passes 40 out of 40.

So `SiteLink` wraps `next/link` with prefetching off, and ESLint refuses
`next/link` anywhere else. A failed request then becomes a normal page load.
The cost is that a page's data (about 3 KiB for the contact page) is fetched
after the click instead of before it.

It also helps on Windows, where `next build` gives the prefetch files the wrong
names (vercel/next.js issue 85374) and every prefetch would fail.

## Evidence

Measured on 28 December 2026 with Next.js 16.5.3, React 19.3.1 and Wrangler
4.177.0, in Cloudflare's runtime on a Windows machine. Nothing was deployed.
Sizes "before" are from the commit this work started from.

- **Pages do not run the Worker.** With the Worker replaced by one that always
  throws, pages, images, page data and unknown addresses were all answered
  normally. Only `/api/enquiry` failed.
- **Sizes, compressed.** The Worker went from 1,181 KiB to 124 KiB (5,492 to
  786 KiB uncompressed). All browser JavaScript together went from 210 KiB to
  212 KiB; the contact page loads 170 KiB of it.
- **No environment values in the build.** Marker values in `.env.local` and
  `.dev.vars` were not in `out/` or the Worker's code.

**Not measured:** anything on Cloudflare itself. That includes the endpoint's
CPU time, and proof from its logs that page views skip the Worker. Only
Chromium was tested, not Safari or Firefox.

## CPU rule (replaces ADR 004's stop rule)

After the first deploy to `workers.dev`, run `wrangler tail --format json`:

1. Open every page. No record may appear.
2. Send 40 valid enquiries to the test sink. The median must be 8 ms or less,
   and no record may have the outcome `exceededCpu`.

Record the results here. If 1 fails, roll back. If 2 fails, the pages are still
safe: reduce what the Worker loads (most of it is Zod) and measure again.

## Consequences

- The free plan's 10 ms and 100,000 requests a day apply to enquiries only. If
  they ran out, the pages would stay up.
- A wrong environment is less visible, because the pages still load. Check
  `GET /api/enquiry` after each deploy, and later with an uptime monitor. It
  proves the settings are valid, not that an email arrives.
- The Worker always requires `SITE_ENV`. Wrangler copies `NODE_ENV` from the
  machine that deploys, so ADR 002's rule could no longer rest on it.
- Typed text is kept in memory, so a full page load clears it. That includes a
  link whose own request failed. If an enquiry was being sent at that moment, it
  still arrives (`keepalive` in `EnquiryForm.tsx`), but the visitor sees no
  result: the form is empty when they come back. They may send it again.
- The browser checks every file again on each full page load. That is about 12
  small requests, 6 KiB in total, and nothing is downloaded twice. Following a
  link does not repeat them. A year-long cache for `/_next/static/` would avoid
  the checks, but Cloudflare applies such a rule to "not found" answers too. A
  browser that once missed a script then kept the contact form switched off on
  later visits.
- `sitemap.ts` and `robots.ts` are written at build time. They need
  `export const dynamic = "force-static"`, and `SITE_ENV` must be right when
  the site is **built**.
- `/work/[slug]` needs `generateStaticParams` and
  `export const dynamicParams = false`. An unknown slug is then a real 404.
- A full Content Security Policy can allow the pages' inline scripts by hash,
  listed by a script after the build. Pages stay static.
- Deploy from macOS or Linux, not Windows (the file names above).

## Rollback

Note the live version before the first deploy (`wrangler versions list`).
`wrangler rollback` puts it back without a build. To undo the change itself,
revert its pull request and deploy. No data or DNS is involved.

## What would reverse this

- A page needs work per request: sign-in, personal content, or edits that must
  appear without a build.
- A Next.js major version makes Cache Components compulsory while exports still
  do not support them. Until then, stay on 16. vercel/next.js pull request
  95485 adds that support.
- Cloudflare starts to charge for static assets or limits them.

If Next.js fixes the prefetch bug, `SiteLink` is the one place to change. The
end-to-end test above says whether it is safe.

## Sources

Read on 26 December 2026:

- developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- developers.cloudflare.com/workers/static-assets/binding/ (`run_worker_first`)
- developers.cloudflare.com/workers/static-assets/headers/
- developers.cloudflare.com/workers/platform/limits/
- vercel.com/legal/terms, docs.github.com (GitHub Pages limits),
  netlify.com/pricing

Read on 28 December 2026, in the documentation that ships with Next.js 16.5.3:

- "Static exports" and "Using a CDN with Next.js"
