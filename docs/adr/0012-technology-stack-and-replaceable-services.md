# ADR 0012: TypeScript stack on PostgreSQL alone, supporting services behind adapters

- Status: Accepted
- Date: 2027-01-02
- Builds on: [ADR 0009](0009-mvp-full-term-on-one-platform.md), [ADR 0010](0010-self-contained-installations.md), [ADR 0015](0015-source-available-licence-and-code-reuse.md)

## Context

One part-time owner and several AI agents build the platform, and each university runs it with Docker Compose. Unenforced module boundaries are the best-evidenced weakness of open-source learning platforms. Registration needs strict control of concurrent writes. Universities differ in the cache, storage and mail services they already run.

## Decision

**Stack**

- Backend: NestJS on Fastify, run on the current Node.js LTS. Zod schemas validate requests and produce the OpenAPI specification; the client is generated from it with Orval.
- Data: PostgreSQL through Prisma ORM. The official image is used, and only the bundled extensions that are needed are switched on. Raw SQL stays inside a module's data layer.
- Background jobs: pg-boss in the same database, so a job is saved in the same transaction as the data it belongs to.
- Frontend: React single-page apps with Vite, TanStack Router and TanStack Query. No server rendering: almost every page is behind sign-in, and mobile apps will use the same API.
- Interface: our own design system on Tailwind CSS, shadcn and Base UI. Screens from permissively licensed sources are ported one at a time. Messages are written in ICU format and compiled by Paraglide.
- Tooling: Bun workspaces and Turborepo. `bun lint`, `bun fmt` and `bun check` read the oxlint, oxfmt and TypeScript configuration files. dependency-cruiser fails CI when a module imports another module's internals. Vitest and Playwright test new code; the two existing packages keep `bun test`.

**Replaceable services**

- Cache, file storage, outgoing mail, virus scanning, payment and external integrations each sit behind a platform interface. Configuration chooses the adapter; feature code never changes. Every adapter passes the same tests.
- The default adapter provides the whole function. No feature or layer is missing or switched off because an optional service is absent: without Redis, the cache runs on PostgreSQL.
- Defaults: an unlogged PostgreSQL table for the cache, with Redis or Valkey as the alternative; SeaweedFS for files, through the S3 API; Stalwart for outgoing mail, through SMTP; ClamAV for virus scanning. Caddy is the reverse proxy.
- The cache never holds the only copy of anything.
- PostgreSQL and the job queue are not replaceable.

**Versions**

- Exact versions are pinned and updated weekly, security fixes at once. An agent reads each changelog and opens an issue for a feature worth adopting. Patch and minor updates are high trust. Major updates, and any update to Prisma, PostgreSQL or sign-in, are low trust.

Rejected:

- Hono: every module convention would be ours to invent and defend.
- Next.js: one more server to run per site, and business logic can slip past the API.
- Paragon as the base: it stops at React 18, and registration, timetable, fees and transcript screens need their own design anyway.
- Drizzle: faster in our trial and closer to SQL, but 1.0 is still a release candidate. Prisma 8 is stable and checks the database against the schema.
- Redis as a requirement: one more service for every university to run and back up.
- MinIO (archived), Garage (no object versioning) and RustFS (1.1 released in December 2026 with a batch of authorisation flaws).

## Consequences

- Prisma 8 is weeks old. It has no window functions, common table expressions or set operations in its query builder, and we found no support for exclusion constraints, so these are written in SQL.
- pg-boss's own Prisma adapter does not work with Prisma 8. Sharing one `pg` connection does, and needs a single transaction helper.
- Prisma's command-line telemetry is on by default and must be switched off.
- Only SeaweedFS's S3 port may be reachable, and only through the reverse proxy; its internal ports have had unauthenticated access flaws.
- Virus scanning is always on, so even the one-machine layout must have memory for it.
- Changing the file storage adapter means copying the files. A service outside Vietnam still needs a transfer assessment.
- Stalwart also has a paid edition; only its AGPL features are used. Its default image contains paid-edition files, so installations pull it from the publisher and the project never redistributes it.
