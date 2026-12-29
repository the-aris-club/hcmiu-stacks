# Blackboard Learn (HCMIU) — Reverse-Engineering Notes

Target: `https://blackboard.hcmiu.edu.vn/` (HCMIU-branded Blackboard Learn front end plus Learn REST API).  
Package: [`@hcmiu/blackboard`](../../packages/blackboard).

Status date: 2026-12-29.

> **Untrusted target data:** Captured HTML/headers/JSON are analyzed as data only. No scripts or links from target content are executed or followed outside the documented protocol. All tests use synthetic fixtures and loopback emulators. Raw captures and the REA bundle remain outside the repository.

> **Authentication boundary:** No valid Blackboard-specific credentials or REST API key/secret were available. One live web-login attempt was made with the stored HCMIU student portal credential; it returned the observed invalid-credentials page and was not retried, varied, or brute-forced. Blackboard authenticated UI, authenticated REST, and live logout therefore remain **inferred/synthetic** below.

## 1. Evidence index (REA)

| Area | Primary REA evidence | Supporting analysis view | What it anchors |
| --- | --- | --- | --- |
| HCMIU landing page `/` | `ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e` | `ev_ef04cc0e67be609a9b1c2af3e36bf927116cb38db7351f4d308446416136f296` | Custom landing shell, headings, links, login form/nonce, maintenance announcement, cookies, product headers. |
| Learn login page `/webapps/login/` | `ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6` | `ev_ba5c40605d84433f94756fe82bdc1e0ed4d98e6c0cc23acb99f59ca43ea4f0a5` | Login form structure, fresh per-render nonce, maintenance announcement, links. |
| Guest-login flow | `ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531` | `ev_ec4d6a852fed1892f2b870232b35f3a87f2f3afea4175f32570ceee778eb81ee` | Unauthenticated catalog redirect target; guest login returns login page with maintenance notice and no guest session. |
| Root browser scenario | `ev_47f979335febef71ad38896d10f07142f9a5de4de99609a53fd768169d39f2fe` | `ev_027387fbf9b4413b740df5660bfe1aa86e277542ada281a38460cd13d51b5c28` | Supplementary browser capture of root landing. |
| Landing recapture (2026-12-29) | `ev_83b5bc91460c8f86fa1af30f71b6bb69397474bb04a2e91bace8e9fd541be41b` | `ev_68294287e3bf04467221442ee2bdb9d2b0a42afb795344442da69d563c5a51b5` | Fresh public capture of `/` with custom shell, login form/nonce, links, announcements, cookies, headers. |
| Learn login recapture | `ev_520b24e6e50a0420bb67ecb1d35612700b29dae5c365d57b723a72a766cc5a75` | `ev_53a491fe217753f9443e7859a7678b8076d8736df7c219dcea699e374f3c773f` | Fresh `/webapps/login/` render and per-render nonce. |
| Guest-login direct | `ev_74aa4ef6c3647a344e8e7c7b857fd2c5896829b38509313b5946f8c9dfb98a1b` | `ev_c551857b25f4e61ca0a8590ab3ad9e0b177e42a32c150f72742af01a247e84c5` | Direct `?action=guest_login` still returns login page + maintenance notice, no guest session. |
| Catalog redirect → guest login with `new_loc` | `ev_34860ec3cef24f0e8054eafc999b1c0d39d946b822310ca54317e6245cf598dd` | `ev_ef9ff584a38bab615ade194db450d6378bd10597504076e335726973c9bc0e14` | Unauthenticated `viewCatalog?type=Course` redirect target preserves requested catalog in `new_loc`. |

REST-specific observations came from a local Learn API swagger capture (version `3900.121.0`, 196 paths, global bearer security) and live unauthenticated token/API requests recorded during investigation. Those REST facts do not have dedicated records in the exported REA bundle and are therefore identified by source rather than assigned REA Evidence IDs.

## 2. Target overview and observed public behavior

### 2.1 Instance fingerprint

From live response headers observed during the root/login capture:

- `X-Blackboard-product: Blackboard Learn ™ 3900.13.0-rel.31+9040981`
- `X-Blackboard-appserver: BBSvr2.blackboard.hcmiu.edu.vn`
- Cookies set: `s_session_id`, `JSESSIONID`.

The public shell is an HCMIU-customized Blackboard Learn page (branding “BLACKBOARD / International University”) with headings such as `USER GUIDES`, `QUICK LINKS`, `BLACKBOARD`, and `Have an account?`. It includes a maintenance announcement, navigation links, and a custom login form posting to `/webapps/login/`.

### 2.2 Landing page and login form

Observed on `/` (`ev_e41ca9...` / view `ev_ef04cc...`) and `/webapps/login/` (`ev_f37c3f...` / view `ev_ba5c40...`):

- Login form `method="POST"`, `action="/webapps/login/"`, accessible via form name `login` (with onsubmit validation in the observed markup).
- Inputs/controls include:
  - username `user_id`
  - password `password`
  - submit/button `login` with value `Login`
  - hidden `action=login`
  - hidden `new_loc` (redirect-after-login target)
  - hidden anti-CSRF nonce `blackboard.platform.security.NonceUtil.nonce`
- A fresh nonce is rendered on each page GET.
- Public links observed include Course Catalogue (`/webapps/blackboard/execute/viewCatalog?type=Course`), Guest Access (`/webapps/login/?action=guest_login`), and Forgot Your Password (`/webapps/blackboard/password`).
- Both the landing page and `/webapps/login/` render a maintenance announcement; the parser captures announcements and exposes the first maintenance-containing one as `maintenanceNotice`.

### 2.3 Login attempt and failure

- `buildLoginFormBody` submits hidden form fields (preserving nonce/action/new_loc semantics), credentials, and the submit control. `newLocation` can override the hidden `new_loc` value.
- The single live login attempt used the stored Edusoft student credential (the only credential available) and returned the failure below; no retry or credential variants were attempted.
- The observed failed login response is **HTTP 200** containing `#loginErrorMessage` with the exact text:
  > `The username or password you typed is incorrect. Please try again. If you still can't log in, contact your system administrator.`
- The failed page contains a fresh nonce. The client throws `BlackboardLoginError('INVALID_CREDENTIALS', ...)` and performs **no retry**. The live session's single failed attempt was recorded during investigation; raw captures are not committed.
- Success behavior (HTTP 302 redirect to `new_loc` or the catalog) is implemented as inferred standard Learn behavior; the client follows the redirect and returns the resulting page. No successful live login was performed.

### 2.4 Catalog and guest access

- Observed unauthenticated `GET /webapps/blackboard/execute/viewCatalog?type=Course` returns **302** with `Location: /webapps/login/?action=guest_login&new_loc=...` where `new_loc` encodes the requested catalog URL (recaptured in `ev_34860e...` / view `ev_ef9ff5...`).
- Following guest login returns the login page with the maintenance announcement and **no guest session** (observed; `ev_645414...` / view `ev_ec4d6a...` and recaptured in `ev_74aa4e...` / view `ev_c55185...`). The client reports `granted: false`, `maintenanceNotice`, and the login page parse.
- **Inferred / synthetic:** authenticated catalog table markup (columns `Course ID / Title / Description / Instructors`, rows with course links) was not captured. `parseCatalogPage` tolerantly parses any table with a `catalogTable`/catalog-like id/class and those headers; the emulator renders a synthetic authenticated catalog.

### 2.5 Logout

- `GET /webapps/login/?action=logout` is **inferred** from standard Blackboard Learn convention (not captured live in local artifacts). `BlackboardClient.logout()` calls it, follows a redirect if present, clears the in-memory cookie jar, and returns the result.
- The emulator implements this inferred route and clears session cookies/server sessions.

## 3. Public client API (`BlackboardClient`)

Options: `baseUrl` (default `https://blackboard.hcmiu.edu.vn`), injectable `fetch`, `cookieJar` (default `MemoryCookieJar`), `timeoutMs` (default 15s), `userAgent`.

| Method | Behavior |
| --- | --- |
| `fetchLanding()` | GET `/`, parse HTML and login form. |
| `fetchLoginPage()` | GET `/webapps/login/`, parse login form/nonce/links/announcements. |
| `login(username, password, { newLocation? })` | Fresh GET of login page, one POST to parsed form action, no retries. On failed page throws `BlackboardLoginError('INVALID_CREDENTIALS', message)`; on 401/403 maps invalid credentials; other errors map to HTTP/unexpected-page errors. On 302 follows redirect and returns page/URL/location. |
| `fetchCatalog(type = 'Course')` | Single GET with current cookies. If redirected to login, follows guest outcome and returns `authenticated: false`, `redirectLocation`, and `guestLogin`; otherwise parses a catalog and returns it. |
| `guestLogin()` | GET `/webapps/login/?action=guest_login`; reports `granted` only when no login form, maintenance notice, or error is present. |
| `fetchAuthenticated(pathOrUrl, init?)` | Follows redirects with login detection; throws `BlackboardSessionError` on login redirect or a 200 page containing a login form. |
| `logout()` | Inferred GET logout route; follows redirect; clears cookie jar. |
| `resolveUrl(pathOrUrl, base?)` | Resolves relative/absolute URLs and throws on invalid URLs. |

Errors: `BlackboardError`, `BlackboardHttpError`, `BlackboardSessionError`, `BlackboardLoginError` (codes `INVALID_CREDENTIALS`, `UNEXPECTED_PAGE`, `SESSION_EXPIRED`, `UNKNOWN`), and `BlackboardApiError` for REST.

Session transport: `MemoryCookieJar` stores Set-Cookie values with path/domain scoping, expiry, and clearing; redirects are followed manually while capturing cookies at each hop.

## 4. REST API contract (`BlackboardRestClient`)

## 4.1 Observed API facts

From the local swagger capture (Learn APIs `3900.121.0`, 196 paths, global bearer security) and observed unauthenticated endpoint responses:

- **Base:** `/learn/api/public/v1` and `/learn/api/public/v3`.
- **OAuth token endpoint:** `POST /learn/api/public/v1/oauth2/token`
  - `Authorization: Basic <base64(clientKey:clientSecret)>`
  - `Content-Type: application/x-www-form-urlencoded`
  - body empty in the observed successful pattern; the grant type is a **query parameter**: `?grant_type=client_credentials`.
  - success JSON fields: `access_token`, `token_type`, `expires_in` (optional `refresh_token`, `scope`, `user_id` preserved through index signature).
- **Observed token error when Basic Authorization is missing:** HTTP 400 with JSON shaped like:
  `{"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}`
  (the live body includes `extraInfo`; the synthetic fixture uses explanatory text, while the client preserves whatever field value is returned).
- **Observed unauthenticated resource error:** HTTP 401:
  `{"status":401,"message":"API request is not authenticated."}`
- **`RestException` schema:** `message` required; optional `status` (swagger declares string, observed live numeric bodies are accepted by the parser), `code`, `developerMessage`, `extraInfo`, plus extension fields.
- **Paging:** list endpoints accept `offset`/`limit` and return `{ "results": [...], "paging": { "nextPage": "...", "previousPage": "..." } }`; query filters/expands use dotted field names (for example `availability.available`, `contact.email`) and `expand=user`.
- **Wrapped resource families:** courses (v1 and v3, list/get), users (list/get), terms (list/get), course users/memberships (list/get, `expand=user`, role filters), gradebook columns (list/get), attempts (list/get), column grades (list/get), gradebook user grades (list/get). The swagger contract also defines other paths; only the wrapped/emulated subset is implemented.

### 4.2 Client behavior (observed contract + inferred client logic)

`BlackboardRestClient` options: `baseUrl`, required `key`/`secret`, `fetch`, `timeoutMs`, `userAgent`, `tokenSkewSeconds` (default 60), injectable `now`, `tokenPath` (default `/learn/api/public/v1/oauth2/token`).

- **Token retrieval:** Basic UTF-8 encoding of `key:secret`; `grant_type=client_credentials` query parameter; form-urlencoded request; non-2xx becomes `BlackboardApiError`. Missing/non-JSON/invalid token response throws `BlackboardError`.
- **Caching and concurrency (inferred):** token cached with expiry `now + max(0, expires_in - skew) * 1000`; concurrent callers share one in-flight token request (single-flight); `getAccessToken({ forceRefresh: true })`, `refreshAccessToken()`, and `invalidateToken()` are exposed.
- **401 retry (inferred):** authenticated REST requests receiving 401 trigger at most one forced token refresh and one retry; a second 401 is surfaced as `BlackboardApiError` (no infinite loops).
- **Errors:** non-2xx responses parse JSON or fall back to raw text; `parseRestException` validates an object with string `message` and preserves numeric/string status; `BlackboardApiError` exposes `body`, `rawText`/`bodySnippet`, `apiMessage`, `apiStatus`, `code`, `developerMessage`, `extraInfo`, and `rest`.
- **Paging helpers:** `collectPagedResults(first, fetchPage)` follows `paging.nextPage` with loop protection; convenience `listAll*` wrappers page through results. Invalid paging values (`offset`/`limit`) produce typed API 400 errors.
- **Request utility:** `request<T>(method, pathOrUrl, { query, body, headers, auth, retryOnUnauthorized, signal })` supports query normalization, JSON/string/URLSearchParams bodies, optional bearer auth, and per-request retry control.
- **Typed wrappers:** `listCourses`, `listAllCourses`, `getCourse`, `listCoursesV3`, `listAllCoursesV3`, `getCourseV3`, `listUsers`, `listAllUsers`, `getUser`, `listTerms`, `listAllTerms`, `getTerm`, `listCourseUsers`, `listAllCourseUsers`, `getCourseUser`, `listGradebookColumns`, `listAllGradebookColumns`, `getGradebookColumn`, `listAttempts`, `listAllAttempts`, `getAttempt`, `listColumnGrades`, `listAllColumnGrades`, `getColumnGrade`, `listGradebookUserGrades`, `listAllGradebookUserGrades`, `getGradebookUser`.

### 4.3 Evidence boundary for REST

- **Observed:** token endpoint URL/method/Basic auth/query `grant_type`/form content type/success field names; missing-Authorization 400 body; unauthenticated API 401 body; `RestException` shape; paging query/response shape and wrapped resource model shapes (from swagger).
- **Inferred:** token expiry/skew caching, single-flight refresh, 401 refresh-and-retry, error messages for invalid emulator credentials/grants, default page limit/offset handling, typed wrapper method ergonomics.
- **Synthetic:** accepted test credentials (`demo-key`/`demo-secret`), bearer token values, user/course/term/gradebook data, pagination fixtures, and the unobserved token error `extraInfo` explanatory text in fixtures.

## 5. Synthetic emulator

`BlackboardEmulator` (`packages/blackboard/src/emulator/`) reproduces the observed public and REST contracts with in-memory synthetic state:

- **Defaults:**
  - web login: `student.demo` / `demo-pass-1234`
  - REST client credentials: `demo-key` / `demo-secret`
  - token TTL 3600s; default page limit 20; configurable `apiKey`, `apiSecret`, `tokenTtlSeconds`, `pageLimit`, `maintenanceNotice`.
- **Public routes:**
  - `GET /` → landing with synthetic login form, fresh nonce, `s_session_id` and `JSESSIONID` cookies, maintenance notice.
  - `GET /webapps/login/` → fresh nonce each render; maintenance notice; login form.
  - `POST /webapps/login/` → validates nonce + credentials; failure returns HTTP 200 with `#loginErrorMessage` and fresh nonce; success 302 to safe local `new_loc` or `/webapps/blackboard/execute/viewCatalog?type=Course`. Protocol-relative/unsafe `new_loc` values are rejected. Invalid nonce returns synthetic session-expired message (`EMULATOR_LOGIN_SESSION_EXPIRED_MESSAGE`).
  - `GET /webapps/login/?action=guest_login` → login page with maintenance notice and no guest session.
  - Unauthenticated `GET /webapps/blackboard/execute/viewCatalog?type=Course` → 302 `/webapps/login/?action=guest_login&new_loc=...`.
  - Authenticated catalog → synthetic HTML table; inferred logout route `?action=logout` clears cookies/session.
- **REST routes:**
  - `POST /learn/api/public/v1/oauth2/token` → observed missing-Authorization 400 body when Authorization is absent/malformed; synthetic validation of grant/client credentials; issues opaque bearer tokens with deterministic prefix for tests; token issuance count tracked.
  - Bearer-protected `/learn/api/public/v1|v3/*` → missing/invalid/expired/revoked token returns observed 401 body; supports the wrapped course/user/term/membership/gradebook/attempt/grade endpoints with filters, `expand`, pagination via `offset`/`limit` and `nextPage`.
  - Synthetic data includes 4 users, 2 terms, multiple courses, memberships, gradebook columns, attempts, and grades under `.example.invalid` emails and demo IDs.
- **Lifecycle:** `start({ port: 0 })` returns `url`, `port`, `hostname`, `store`, `server`, `close`; `close()` stops the loopback server; `handle(request)` is exposed for direct testing.
- **Limitations:** no live HTTP client calls, no real OAuth client, no persistent storage, no real Blackboard UI beyond observed/inferred shapes, and no real credentials.

## 6. Observed vs inferred vs synthetic vs unknown

| Area | Status |
| --- | --- |
| Landing page, login form action/fields/nonce, fresh nonce, links/headings, maintenance notice | Observed (REA `/`, `/webapps/login/`) |
| Cookies `s_session_id`/`JSESSIONID`, product/appserver headers | Observed (REA root) |
| Failed login HTTP 200 + `#loginErrorMessage` text + fresh nonce | Observed in single live login attempt; constant in source/tests; no retries |
| Unauthenticated catalog redirect + guest-login maintenance/no session | Observed (REA guest flow, redirect recapture + live redirect) |
| Login success redirect, authenticated catalog markup, logout endpoint | Inferred/synthetic (blocked: single live attempt failed; no valid Blackboard credentials) |
| Authenticated live functionality (courses, grades, content, logout) | Blocked/unavailable; no retries or brute force |
| Token endpoint mechanics, missing-Authorization 400, REST 401, RestException, paging/swagger schema | Observed from local swagger capture + unauthenticated live protocol observations |
| Token caching/skew/single-flight/401 retry, synthetic error variants, wrapper convenience behavior | Inferred + synthetic tests |
| Authenticated live REST data (courses/users/grades) | Unavailable / synthetic emulator only |

## 7. Security and data hygiene notes

- No real cookies, nonces, usernames, passwords, API keys, course enrollments, or PII are committed. The emulator's users/emails/courses/IDs are fake (`*.example.invalid`).
- Tests perform zero live network calls: clients accept injected `fetch` or target loopback emulators; fixtures are synthetic JSON/HTML.
- The public client deliberately does not retry failed logins, and only one live failed login attempt was ever made. No credential stuffing or brute-force logic exists.
- HTML parsing excludes script/style text by default, ignores `<noscript>` error text heuristically where needed, and never executes scripts from target pages.
- The emulator restricts `new_loc` redirects to local paths to avoid open-redirect behavior and binds loopback only.
- The REST client sanitizes query parameters and encodes path segments; tokens are held in memory only and never logged.

## 8. Verification

- `packages/blackboard/test/html.test.ts` — HTML entity parsing, tolerant tree, `noscript` ancestry.
- `packages/blackboard/test/pages.test.ts` — landing/login/error/new_loc parsing, login body building, catalog/guest parsing.
- `packages/blackboard/test/public-client.test.ts` — landing, fresh nonce, failed login, successful synthetic login, `new_loc`, guest maintenance, authenticated fetch guard, logout.
- `packages/blackboard/test/rest-client.test.ts` — Basic token flow, caching/skew/401 retry, observed 400/401 bodies, RestException parsing, paging, typed wrappers.
- `packages/blackboard/test/emulator.test.ts` — public emulator routes, nonce/credentials/session lifecycle, OAuth/REST emulator, lifecycle.
- Fixtures under `packages/blackboard/test/fixtures/` are synthetic (HTML + JSON).
