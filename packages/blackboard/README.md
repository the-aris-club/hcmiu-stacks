# @hocxa/blackboard

Clients, parsers and synthetic emulator for Blackboard Learn, the old learning management system at HCMIU (`https://blackboard.hcmiu.edu.vn/`).

Public landing/login/guest/catalog client with nonce handling and session-cookie transport, read-only authenticated student web client and parsers (portal, courses, grades, assignments, global tools, DWR), OAuth2 client-credentials REST client with paging and typed wrappers, RestException parsing, and a synthetic Blackboard Learn emulator exposing the observed public, student-UI, and `/learn/api/public/v1|v3` endpoints.

Independent interoperability work, not affiliated with or endorsed by HCMIU or the product's vendor. Terms are in [GLOSSARY.md](GLOSSARY.md); the protocol evidence is in [docs/research/blackboard.md](../../docs/research/blackboard.md).

## Usage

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

Authenticated student web client:

```ts
import { BlackboardEmulator, BlackboardStudentClient } from '@hcmiu/blackboard';

const emulator = new BlackboardEmulator();
const server = emulator.start({ port: 0 });
const student = new BlackboardStudentClient({ baseUrl: server.url });

try {
  await student.login('student.demo', 'demo-pass-1234');
  const portal = await student.fetchPortal('_1_1');
  const courses = await student.fetchCourseList();
  const grades = await student.fetchMyGrades(courses.courses[0]!.id);
  console.log(portal.portal.tabs.map((tab) => tab.label), grades.grades.rows.length);
} finally {
  server.close();
}
```

The client refuses requests that can change server state unless it is constructed with `allowWrites: true` ([ADR 0006](../../docs/adr/0006-write-lock-and-all-role-scope.md)). Use the flag only against the emulator.

## Emulator

```bash
bun run dev   # http://127.0.0.1:4011 (PORT/HOST override)
```

Synthetic credentials, valid only in the emulator:

- Web: `student.demo` / `demo-pass-1234`
- REST client credentials: `demo-key` / `demo-secret`

## Design

- **Public client:** GET landing/login with fresh nonce, single POST login attempt (no retries), `#loginErrorMessage` parsing, catalog redirect detection with guest outcome, authenticated fetch guard against login pages, and inferred logout route.
- **Authenticated student web client:** read-only portal tabs/modules and lazy course-list refresh, course launcher/home/menu/content, announcements with context-dependent filters, staff contacts, discussions, assignment view/history, My Grades, live course tools/toggle fields, group pages, global tools/notification hub/general/per-course/bulk matrices and error receipts, catalog search (POST `NewSearch` and GET `SavedSearch`), and DWR plaincalls using the portal path-scoped `JSESSIONID`. Forms are parsed as descriptors only; write POSTs are never issued.
- **Authenticated parsers and DWR:** tolerant parsers for portal XML/CDATA fragments, visible-heading extraction, course/content/assignment/grade markup, live catalog form/table markup, notification matrices/errors, generic tool tables/forms, and DWR request/response data (including observed `getViewInfo` and argument-count exceptions) without evaluating JavaScript.
- **REST client:** OAuth client-credentials token request with Basic auth and `grant_type=client_credentials` query parameter, cached token with expiry skew and single-flight refresh, one refresh-and-retry on 401, offset/limit paging with `nextPage` traversal, typed course/user/term/membership/gradebook wrappers, and `RestException` → `BlackboardApiError` conversion.
- **Emulator:** reproduces observed public pages, fresh nonces, session cookies (`s_session_id`, root and portal-scoped `JSESSIONID`), portal login redirect, synthetic live-like authenticated student pages/refresh XML/catalog form/table/notification matrices/DWR callbacks and exceptions, guest maintenance behavior, observed token/401 error bodies, bearer-protected v1/v3 endpoints, and synthetic paginated typed data. Write endpoints on student pages return read-only HTTP 405 errors.

## Evidence and limits

the landing page, login form/nonce, failed-login page, guest-login behavior, unauthenticated catalog redirect, OAuth token errors, unauthenticated REST 401 response, and the Learn REST API contract were observed, including fresh public recaptures. A read-only authenticated student web session later captured the portal login redirect, path-scoped portal cookie, tabs/modules, lazy course-list refresh, course home/menu/content, announcements, staff contacts, discussions, assignment view/history, My Grades, course tools, group pages, global tools, notification settings, catalog search, and DWR plaincall contracts. Authenticated UI details with sparse live content and many page bodies are synthetic reconstructions in the emulator. **Logout server details and authenticated REST calls with real API credentials remain inferred/unavailable**; no write/submit/upload/email actions were performed. The earlier single failed login attempt was not retried, varied, or brute-forced.
