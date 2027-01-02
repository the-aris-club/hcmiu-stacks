# ADR 0004: Separate Blackboard public web, REST, and emulator boundaries

- Status: Accepted; authenticated student web layer added by [ADR 0005](0005-blackboard-authenticated-student-layer.md)
- Date: 2026-12-29

## Context

HCMIU Blackboard exposes at least three distinct surfaces: a custom public landing/login front end, the standard Learn web session flow, and a versioned REST API. At the time of this decision, no valid Blackboard-specific UI or REST credentials were available; one live web-login attempt with the stored Edusoft student credential failed and was not retried. Observed public behavior and observed unauthenticated API errors therefore must not be conflated with inferred authenticated behavior. A later authenticated student web session is covered by ADR 0005; authenticated REST with real API credentials remains unobserved.

## Decision

Split `@hcmiu/blackboard` into explicit layers:

1. **Public web client** (`public-client.ts`, `pages/login.ts`, `pages/catalog.ts`):
   - Parses the HCMIU landing and `/webapps/login/` login forms, including the rotating `blackboard.platform.security.NonceUtil.nonce`, hidden `action`/`new_loc`, and `#loginErrorMessage`.
   - Performs a single login POST per call, follows a success redirect, and never retries invalid credentials.
   - Detects unauthenticated catalog redirects to guest login and reports `granted: false` with maintenance notice when applicable.
   - `fetchAuthenticated` rejects login redirects or pages containing the login form rather than treating them as authenticated content.
   - Logout `/webapps/login/?action=logout` remains inferred/emulated; authenticated catalog/course behavior is covered by ADR 0005.
2. **REST client** (`rest.ts`, `types.ts`):
   - Implements OAuth2 client-credentials token retrieval against `POST /learn/api/public/v1/oauth2/token` with Basic auth, form-urlencoded content type, and `grant_type=client_credentials` as a query parameter.
   - Caches bearer tokens with expiry skew, single-flight concurrent token requests, single forced refresh plus one retry on 401, and `invalidateToken()`/`refreshAccessToken()`.
   - Parses observed `RestException` bodies into `BlackboardApiError` preserving status, raw text, and parsed body.
   - Implements paging (`offset`/`limit`, `nextPage` traversal with loop guard) and typed wrappers for courses (v1/v3), users, terms, course memberships, gradebook columns, attempts, column grades, and user grades.
3. **Synthetic emulator** (`emulator/`):
   - Reproduces observed public flows, fresh nonces, observed error messages/bodies, synthetic OAuth token issuance, bearer enforcement, and paginated synthetic endpoints.
   - Uses loopback binding and synthetic credentials/data only; no live proxy.
4. **Evidence labels**:
   - Observed public pages cite REA Evidence IDs `ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e` (root), `ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6` (`/webapps/login/`), and `ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531` (guest login), plus analysis views `ev_ef04cc0e67be609a9b1c2af3e36bf927116cb38db7351f4d308446416136f296` and `ev_ba5c40605d84433f94756fe82bdc1e0ed4d98e6c0cc23acb99f59ca43ea4f0a5`. Fresh public recaptures are recorded as `ev_83b5bc91460c8f86fa1af30f71b6bb69397474bb04a2e91bace8e9fd541be41b` (root), `ev_520b24e6e50a0420bb67ecb1d35612700b29dae5c365d57b723a72a766cc5a75` (login), `ev_74aa4ef6c3647a344e8e7c7b857fd2c5896829b38509313b5946f8c9dfb98a1b` (direct guest login), and `ev_34860ec3cef24f0e8054eafc999b1c0d39d946b822310ca54317e6245cf598dd` (catalog redirect with `new_loc`).
   - REST contract details are sourced from a local Learn API swagger capture (3900.121.0, 196 paths) and observed unauthenticated token/401 exchanges; docs do not attach REA IDs to facts not present in the exported bundle.

## Consequences

- Callers can use the public web client without REST credentials and the REST client without browser cookies.
- Authenticated UI and API limitations are explicit and testable against synthetic emulator behavior.
- Token caching/retry and typed wrappers can evolve without altering observed public login semantics.
