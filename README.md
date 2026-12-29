# hcmiu-stacks

Clean-room TypeScript monorepo containing protocol clients, HTML parsers, domain logic, and offline synthetic emulators for two HCMIU web stacks:

- **Edusoft** — `https://edusoftweb.hcmiu.edu.vn/default.aspx` (ASP.NET WebForms + AjaxPro academic portal)
- **Blackboard Learn** — `https://blackboard.hcmiu.edu.vn/` (HCMIU landing/login, public catalog, Learn REST API)

This is an independent research and interoperability project. It is not affiliated with or endorsed by HCMIU, Edusoft, or Anthology/Blackboard. All runtime tests run against local synthetic emulators; no live HCMIU requests, real credentials, or real student data are used in tests or fixtures.

## Packages

| Package | What it does |
| --- | --- |
| [`@hcmiu/edusoft`](packages/edusoft) | Cookie-jar HTTP session, tolerant HTML parser with hidden-link filtering, WebForms/AjaxPro protocol helpers, page parsers (including home/news/about, notifications, and profile password mode), registration configuration/catalog/39-field decision engine, orchestration client, and an ASP.NET WebForms/AjaxPro-compatible synthetic emulator. |
| [`@hcmiu/blackboard`](packages/blackboard) | Public landing/login/guest/catalog client with nonce handling and session-cookie transport, OAuth2 client-credentials REST client with paging and typed wrappers, RestException parsing, and a synthetic Blackboard Learn emulator exposing the observed public flow and `/learn/api/public/v1|v3` endpoints. |

## Documentation

- [Glossary](GLOSSARY.md) — domain and protocol vocabulary.
- [Architecture decisions](docs/adr/) — clean-room evidence, synthetic emulators, and package boundaries.
- [Edusoft research](docs/research/edusoft.md) — observed protocol, page contracts, registration decision tree, quirks, and emulator behavior, with REA Evidence IDs.
- [Blackboard research](docs/research/blackboard.md) — observed public behavior, REST/OAuth contract, inferred pieces, and emulator behavior, with REA Evidence IDs where captured.

## Quick start

```bash
bun install
bun run check-types
bun run build
bun test
```

The root scripts are Turbo tasks:

```bash
bun run test                 # turbo run test (builds, then runs Bun tests)
bun run test --filter=@hcmiu/edusoft
bun run test --filter=@hcmiu/blackboard
```

Package-level shortcuts:

```bash
cd packages/edusoft && bun test
cd packages/blackboard && bun test
cd packages/edusoft && bun run check-types
cd packages/blackboard && bun run check-types
```

Standalone emulators (loopback only):

```bash
cd packages/edusoft && bun run dev       # http://127.0.0.1:4010 (PORT/HOST override)
cd packages/blackboard && bun run dev    # http://127.0.0.1:4011 (PORT/HOST override)
```

Synthetic demo credentials:

- **Edusoft web:** `student.demo` / `demo-pass-1234`
- **Blackboard web:** `student.demo` / `demo-pass-1234`
- **Blackboard REST client credentials:** `demo-key` / `demo-secret`

These credentials exist only in the emulators and are fake.

### In-memory usage

```ts
import { EdusoftClient, EdusoftEmulator } from '@hcmiu/edusoft';

const emulator = new EdusoftEmulator();
const server = emulator.start({ port: 0 });
const client = new EdusoftClient({ baseUrl: server.url });

try {
  await client.login('student.demo', 'demo-pass-1234');
  const home = await client.getHome();
  const registration = await client.getRegistration();
  console.log(home.parsed.student.maSV, registration.config?.mondphoc);
} finally {
  server.close();
}
```

```ts
import { BlackboardEmulator, BlackboardRestClient } from '@hcmiu/blackboard';

const emulator = new BlackboardEmulator({ pageLimit: 2 });
const server = emulator.start({ port: 0 });
const api = new BlackboardRestClient({
  baseUrl: server.url,
  key: 'demo-key',
  secret: 'demo-secret',
});

try {
  const courses = await api.listAllCourses();
  console.log(courses.map((course) => course.courseId));
} finally {
  server.close();
}
```

## Evidence status and limitations

Every behavior is labeled by evidence strength in the research docs and code comments:

- **Observed** — captured from the live HCMIU targets with REA Evidence IDs or recorded live protocol observations.
- **Inferred** — standard framework/product conventions or reasonable client behavior that was not directly captured.
- **Synthetic** — generated emulator state, fixtures, and error variants created for deterministic offline tests.
- **Unknown / unavailable** — requires credentials, authorization, or data that were not available.

Important boundaries:

- **Edusoft:** core page structures, login/logout, menu, registration configuration, catalog payload, selection callback logic, all observed academic pages, home/news/about pages, notifications shell, profile password-change mode, and teaching-evaluation error surface were observed. The emulator preserves observed quirks and malformed-markup tolerance using synthetic student/course/news/notification data. Live pages with no rows/operations for the captured student (invoice rows, notification item rows, live password change) remain explicitly synthetic/inferred.
- **Blackboard:** the landing page, login form/nonce, failed-login page, guest-login behavior, unauthenticated catalog redirect, OAuth token errors, unauthenticated REST 401 response, and the Learn REST API contract were observed, including fresh public recaptures. **Authenticated Blackboard UI, logout, and authenticated API calls with real credentials were not captured live**: no valid Blackboard-specific credentials were available, and the single live login attempt with the stored Edusoft student credential failed and was not retried. Those behaviors are inferred/emulated and explicitly marked as such. No brute-force or repeated login attempts were made.

## Data hygiene and target-content safety

- No real credentials, session cookies, student PII, raw captured HTML, or raw API dumps are committed. Fixtures under `packages/*/test/fixtures/` are synthetic and use `.invalid` email domains.
- Tests never probe live HCMIU hosts. Emulators bind loopback (`127.0.0.1`) and keep state in memory.
- Live target content is treated as untrusted data. Captured Edusoft pages contain injected hidden SEO-spam anchors/links in low-opacity, one-pixel-high containers; the parsers filter hidden/32-hex anchors, the emulators **never reproduce or follow those links**, and fixtures use only safe synthetic hidden markers to test filtering. Removed/compromised page variants observed during capture are not turned into redirects or traffic.
- REA Evidence IDs identify live captures. The raw REA evidence bundle contains captured content and is intentionally kept outside the repository; only IDs and sanitized synthetic fixtures are committed.

## Repository layout

```text
.
├── packages/
│   ├── edusoft/
│   │   ├── src/
│   │   │   ├── html.ts, entities.ts        # tolerant HTML parser / entity decoding
│   │   │   ├── http.ts, ajaxpro.ts         # cookie jar, HTTP session, AjaxPro wire protocol
│   │   │   ├── webforms.ts                 # WebForms form state / postback building
│   │   │   ├── pages/                      # page parsers (login, schedule, grades, ...)
│   │   │   ├── registration/               # 32-field config, catalog, 39-field decision engine, flows
│   │   │   ├── client.ts                   # EdusoftClient orchestration
│   │   │   └── emulator/                   # synthetic Edusoft WebForms/AjaxPro emulator
│   │   └── test/                           # Bun tests + synthetic HTML fixtures
│   └── blackboard/
│       ├── src/
│       │   ├── html.ts, http.ts            # tolerant HTML parser, cookie jar/session
│       │   ├── pages/                      # login and catalog/guest page parsers
│       │   ├── public-client.ts            # landing, login, catalog, guest, auth fetch, logout
│       │   ├── rest.ts, types.ts           # OAuth/REST client, paging, typed wrappers, RestException
│       │   ├── errors.ts
│       │   └── emulator/                   # synthetic Learn public + REST emulator
│       └── test/                           # Bun tests + synthetic HTML/JSON fixtures
├── docs/
│   ├── adr/                                # architecture decisions
│   ├── research/                           # protocol research with REA Evidence IDs
│   └── agents/                             # repository agent conventions
├── GLOSSARY.md
├── turbo.json
└── tsconfig.base.json
```

## Design highlights

### Edusoft

- **Wire protocol:** `HttpSession` handles cookie scoping, redirects, and form posts; `AjaxProClient` sends `text/plain; charset=utf-8` JSON args, `X-AjaxPro-Method`, optional `X-AjaxPro-Token`, and parses `{value}` / `{error}` envelopes into typed values or `AjaxProRemoteError`.
- **WebForms:** `extractFormState` preserves hidden/ViewState/EventValidation fields; `buildPostData` supports `__EVENTTARGET` / `__EVENTARGUMENT` and field overrides for login, auto-postbacks, paging and logout.
- **Registration:** `getRegistration` extracts the observed 32-field `LoadDSKhoaLop_load(...)` configuration, registered courses and `mondphoc` filter panel. `selectCourse` parses the 39-field pipe-delimited server response and faithfully reproduces the observed callback decision tree (alerts, confirmations, persistence, replacement, online-course handling, and documented no-op quirks). Save/duplicate/delete flows preserve observed callback quirks including the delete HTML substring behavior.
- **Parsers:** schedule (multi-line slots, week labels, tooltips, rowspan matrix), grades (four semesters + latest summary), final/midterm exams (with print link), curriculum, prerequisites, tuition, profile (info/password mode), feedback, e-invoice, notifications shell/rows, and informational pages (home sections/news, news detail/list, about/system info, generic tables/links).

### Blackboard

- **Public client:** GET landing/login with fresh nonce, single POST login attempt (no retries), `#loginErrorMessage` parsing, catalog redirect detection with guest outcome, authenticated fetch guard against login pages, and inferred logout route.
- **REST client:** OAuth client-credentials token request with Basic auth and `grant_type=client_credentials` query parameter, cached token with expiry skew and single-flight refresh, one refresh-and-retry on 401, offset/limit paging with `nextPage` traversal, typed course/user/term/membership/gradebook wrappers, and `RestException` → `BlackboardApiError` conversion.
- **Emulator:** reproduces observed public pages, fresh nonces, session cookies (`s_session_id`, `JSESSIONID`), guest maintenance behavior, observed token/401 error bodies, bearer-protected v1/v3 endpoints, and synthetic paginated typed data.

## Verification

- All tests are deterministic and offline, using `port: 0` loopback servers.
- `bun run check-types`, `bun run build`, and `bun test` cover both packages.
- Source, tests, and documentation intentionally cite REA Evidence IDs for live observations and clearly label inferred/synthetic behavior.

## Legal and safety note

Use this repository only for interoperability research, education, and testing against synthetic data. Do not use it to automate live HCMIU systems without authorization, to bypass authentication, to scrape personal data, or to reproduce malicious injected content. The observed hidden SEO-spam links on Edusoft pages are documented as a target compromise artifact and are intentionally neither parsed as data nor emulated.