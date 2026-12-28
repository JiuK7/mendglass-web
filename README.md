# mendglass-web

Production website for Mendglass, an independent web studio focused on
restaurant websites.

> **Status: scaffold.** This README is a skeleton. Each section is filled in as
> the matching part of the site is built, and it describes only what exists.

## Problem

_To be written with the first complete slice of the site._

## Product requirements

Scope, routes and copy are defined in
[`docs/reference/01-production-brief-v1.1.md`](docs/reference/01-production-brief-v1.1.md).
Identity is defined in
[`docs/reference/03-brand-system-v1.md`](docs/reference/03-brand-system-v1.md).

## Architecture

Engineering baseline:
[`docs/reference/02-engineering-definition-v1.md`](docs/reference/02-engineering-definition-v1.md).
Decisions made during the build are recorded in [`docs/decisions/`](docs/decisions/):

- [001: Stack and rendering](docs/decisions/001-stack-and-rendering.md)
- [002: Enquiry integration boundary](docs/decisions/002-enquiry-integration-boundary.md)
- [004: Hosting on Cloudflare Workers](docs/decisions/004-hosting-cloudflare-workers.md)
- [006: Static export](docs/decisions/006-static-export.md)

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, Vitest
with React Testing Library, Playwright, ESLint (flat config), Prettier and Zod.
Built as a static export and hosted on Cloudflare Workers, with one small
Worker for the enquiry endpoint.
Exact versions are in `package.json` and `pnpm-lock.yaml`; the reasons are in
ADR 001.

## Setup

Requirements:

- Node.js 24 (`.nvmrc`). Use 24.15 or newer: the test DOM (jsdom) declares
  that as its minimum and warns on older 24.x releases.
- pnpm, at the version pinned in `package.json` (`packageManager`). Corepack,
  which ships with Node 24, provides it.

```bash
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
pnpm dev
```

Development environment: macOS (Apple silicon), Node.js 24, pnpm through
Corepack. Windows works for development and for every check below, but not for
deploying (see [Deployment](#deployment)).

## Environment

Server variables are validated in `src/lib/env.ts`.
[`.env.example`](.env.example) lists every name with its description. Real
local values live in `.dev.vars` (gitignored) and are never committed.

| Variable       | Values                                 | Default                                                              |
| -------------- | -------------------------------------- | -------------------------------------------------------------------- |
| `SITE_ENV`     | `development`, `preview`, `production` | `development` in `pnpm dev` and unit tests; required everywhere else |
| `ENQUIRY_SINK` | `test`, `email`, `n8n`                 | `test`                                                               |

Under `pnpm dev`, with nothing set, the site runs as development and
enquiries go to the test sink, which accepts them and delivers them nowhere.
Everywhere else the endpoint refuses every enquiry (503) unless `SITE_ENV` is
set. It is already set to `preview` in two places: `wrangler.jsonc`, for
`pnpm preview` and the `workers.dev` deploy, and `playwright.config.ts`, for
the end-to-end tests.

Each other sink needs its own variables. The endpoint also refuses every
enquiry in production (`SITE_ENV=production`) with the test sink, and in any
environment if a variable is missing or wrong. In the Workers runtime,
`GET /api/enquiry` answers 204 when these settings can be used and 503 when they
cannot. The enquiry boundary is described in ADR 002.

The `email` sink sends each enquiry as one plain-text email through Resend's
HTTP API, with Reply-To set to the enquirer. It needs `RESEND_API_KEY`,
`ENQUIRY_EMAIL_FROM` and `ENQUIRY_EMAIL_TO`. To send a real one from your
machine, put `ENQUIRY_SINK=email` and those three in `.dev.vars` (gitignored)
and run `pnpm preview`. Do not use `.env.local` or any other `.env` file:
`next build` reads them, and the site's variables belong to the Worker.
On the deployed Worker the key is a secret, set with `wrangler secret put`.

## Testing

| Command           | What it does                                                 |
| ----------------- | ------------------------------------------------------------ |
| `pnpm lint`       | ESLint (Next.js Core Web Vitals rules) and Prettier check    |
| `pnpm typecheck`  | Generates route types, then `tsc --noEmit` in strict mode    |
| `pnpm test`       | Vitest unit and component tests (`src`, `worker`, `scripts`) |
| `pnpm build`      | Production build                                             |
| `pnpm check:size` | Fails if a page sends the browser too much code              |
| `pnpm test:e2e`   | Playwright against the built site (`tests/e2e`)              |

Run `pnpm build` before `pnpm check:size` and `pnpm test:e2e`: both read
`out/`. `pnpm format` rewrites files with Prettier.

The size limits are compressed (gzip): 200 KiB of JavaScript for each page,
counting only what that page's HTML loads, and 20 KiB for each CSS file.

The end-to-end tests serve the built files and the Worker with `wrangler dev`,
which is Cloudflare's own runtime on your machine. They use port 3100, and one
test starts a second server on any free port. They always use the test sink, so
they never send email.

They run in three browser engines: Chromium (Chrome and Edge), Firefox and
WebKit (Safari). To run one engine, or one file:

```bash
pnpm test:e2e --project=webkit
pnpm test:e2e accessibility.spec.ts --project=firefox
```

The tests cover:

- what a visitor does on each page, including the enquiry form;
- an accessibility scan (axe-core, WCAG 2.0 to 2.2, levels A and AA) of every
  page and of the form when empty, with field errors, sending, failed and sent,
  390 and 1440 wide;
- no sideways scrolling on any page, 320 to 1440 wide;
- the security headers, the 404 page and the links.

The scan finds only some accessibility problems. Playwright's WebKit is close to
Safari but is not Safari, so it does not replace a check on an iPhone. Safari's
Tab key leaves links out by default; `tests/e2e/keyboard.ts` says how the tests
allow for that. On Windows, no key reaches links in Playwright's WebKit, so the
test moves the focus itself there; CI on Linux presses real keys.

Every pull request to `main`, and `main` after each merge, runs the same steps
in GitHub Actions (`.github/workflows/ci.yml`): install with the frozen lockfile,
lint, typecheck, unit tests, build, the size limit, a trial bundle of the Worker,
then the Playwright tests. If those fail, the Playwright report is attached to
the run.

Dependabot (`.github/dependabot.yml`) proposes newer versions once a month.

## Deployment

Cloudflare Workers, free plan. `pnpm build` writes every page to `out/`, which
Cloudflare serves as files. Only `/api/enquiry` runs code (`worker/index.ts`).
The reasons are in ADRs 004 and 006.

| Command           | What it does                                                       |
| ----------------- | ------------------------------------------------------------------ |
| `pnpm preview`    | Builds the site and runs it locally in the Workers runtime         |
| `pnpm run deploy` | Builds the site and deploys to Cloudflare (needs `wrangler login`) |

Configuration: `wrangler.jsonc` (the Worker and how files are served) and
`public/_headers` (security headers).
Local Workers values go in `.dev.vars`, which is gitignored.

Deploy from macOS or Linux only. On Windows, `next build` gives some of the
exported files the wrong names (vercel/next.js issue 85374).

Use `pnpm run deploy`, not `pnpm deploy`: the short form runs a built-in pnpm
command instead of this script.

Current address: https://mendglass-web.mendglass-web.workers.dev
