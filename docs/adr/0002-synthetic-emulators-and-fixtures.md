# ADR 0002: Offline synthetic emulators as executable contracts

- Status: Accepted
- Date: 2026-12-29

## Context

Most Edusoft and Blackboard behavior requires authenticated sessions or server-side state. Live testing is unsafe, non-deterministic, and unavailable for Blackboard authenticated paths. We still need to verify clients, parsers, state transitions, edge cases, and error envelopes end to end.

## Decision

Build Bun-based synthetic emulators in each package under `src/emulator/` that reproduce observed wire contracts and quirks without contacting live hosts:

- **Edusoft emulator** (`EdusoftEmulator`):
  - Serves `/` → login redirect, `/Default.aspx?page=...`, and `/ajaxpro/<Type>,EduSoft.Web.ashx` handlers.
  - Manages synthetic sessions with `ASP.NET_SessionId`, WebForms hidden fields, login/logout, postbacks, and typed login errors.
  - Exposes the observed 32-field registration configuration, catalog filters, 39-field selection outcome branches, persistence/delete/save flows, synthetic student/academic pages, and configurable rule sets.
  - Preserves observed quirks where tests assert them (for example delete substring slicing, campus warning no-op, malformed table HTML tolerance, full week-label values, relative menu hrefs).
  - Does **not** render or follow injected SEO-spam anchors.
- **Blackboard emulator** (`BlackboardEmulator`):
  - Serves observed public landing/login pages with rotating nonce, `s_session_id`/`JSESSIONID` cookies, failed-login HTTP 200 page, guest maintenance outcome, and unauthenticated catalog redirect to guest login.
  - Serves synthetic authenticated catalog and inferred logout behavior.
  - Serves OAuth2 token endpoint with Basic auth and query `grant_type`, observed missing-Authorization 400 body, observed REST 401 body, and bearer-protected paginated synthetic endpoints for wrapped v1/v3 resources.
  - Binds loopback only, uses in-memory synthetic state, and preserves safe local `new_loc` redirects.

Both emulators are factories with `start({ port: 0 })`, return `url/store/close`, and support standalone `bun run dev` on ports 4010/4011.

## Consequences

- Tests exercise real HTTP loops without any live dependency.
- Emulators serve as executable specifications of the observed contract and make regressions visible.
- Emulator-only error text (for example invalid/nonce-missing login or OAuth client failures) is labeled synthetic/inferred, not claimed as observed.
- Emulators are development/test fixtures, not production reverse proxies; they do not forward traffic to HCMIU.
