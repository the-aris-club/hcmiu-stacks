# @hocxa/edusoft

Client, parsers and synthetic emulator for Edusoft, the old academic portal at HCMIU (`https://edusoftweb.hcmiu.edu.vn/default.aspx`, ASP.NET WebForms and AjaxPro).

Cookie-jar HTTP session, tolerant HTML parser with hidden-link filtering, WebForms/AjaxPro protocol helpers, page parsers (including home/news/about, notifications, and profile password mode), registration configuration/catalog/39-field decision engine, orchestration client, and an ASP.NET WebForms/AjaxPro-compatible synthetic emulator.

Independent interoperability work, not affiliated with or endorsed by HCMIU or the product's vendor. Terms are in [GLOSSARY.md](GLOSSARY.md); the protocol evidence is in [docs/research/edusoft.md](../../docs/research/edusoft.md).

## Usage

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

The client refuses requests that can change server state unless it is constructed with `allowWrites: true` ([ADR 0006](../../docs/adr/0006-write-lock-and-all-role-scope.md)). Use the flag only against the emulator.

## Emulator

```bash
bun run dev   # http://127.0.0.1:4010 (PORT/HOST override)
```

Synthetic credentials, valid only in the emulator:

- `student.demo` / `demo-pass-1234`

## Design

- **Wire protocol:** `HttpSession` handles cookie scoping, redirects, and form posts; `AjaxProClient` sends `text/plain; charset=utf-8` JSON args, `X-AjaxPro-Method`, optional `X-AjaxPro-Token`, and parses `{value}` / `{error}` envelopes into typed values or `AjaxProRemoteError`.
- **WebForms:** `extractFormState` preserves hidden/ViewState/EventValidation fields; `buildPostData` supports `__EVENTTARGET` / `__EVENTARGUMENT` and field overrides for login, auto-postbacks, paging and logout.
- **Registration:** `getRegistration` extracts the observed 32-field `LoadDSKhoaLop_load(...)` configuration, registered courses and `mondphoc` filter panel. `selectCourse` parses the 39-field pipe-delimited server response and faithfully reproduces the observed callback decision tree (alerts, confirmations, persistence, replacement, online-course handling, and documented no-op quirks). Save/duplicate/delete flows preserve observed callback quirks including the delete HTML substring behavior.
- **Parsers:** schedule (multi-line slots, week labels, tooltips, rowspan matrix), grades (four semesters + latest summary), final/midterm exams (with print link), curriculum, prerequisites, tuition, profile (info/password mode), feedback, e-invoice, notifications shell/rows, and informational pages (home sections/news, news detail/list, about/system info, generic tables/links).

## Evidence and limits

core page structures, login/logout, menu, registration configuration, catalog payload, selection callback logic, all observed academic pages, home/news/about pages, notifications shell, profile password-change mode, and teaching-evaluation error surface were observed. The emulator preserves observed quirks and malformed-markup tolerance using synthetic student/course/news/notification data. Live pages with no rows/operations for the captured student (invoice rows, notification item rows, live password change) remain explicitly synthetic/inferred.

## Target content

- Live target content is treated as untrusted data. Captured Edusoft pages contain injected hidden SEO-spam anchors/links in low-opacity, one-pixel-high containers; the parsers filter hidden/32-hex anchors, the emulators **never reproduce or follow those links**, and fixtures use only safe synthetic hidden markers to test filtering. Removed/compromised page variants observed during capture are not turned into redirects or traffic.
