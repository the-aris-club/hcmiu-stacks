# ADR 0005: Authenticated Blackboard student web layer

- Status: Accepted
- Date: 2026-12-31
- Live contract re-probes: 2027-01-01
- Extends: [ADR 0004](0004-blackboard-public-rest-boundary.md)

## Context

After the public and REST boundaries in ADR 0004 were established, a valid HCMIU Blackboard student web credential became available through an untracked local `.env`. A read-only authenticated session was used to observe the student-facing Learn UI without submitting forms, uploading files, sending email, or mutating server state.

The live session confirmed several contracts that were previously inferred or blocked:

- Successful web login redirects to the portal tab `/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1`.
- Blackboard can hold separate path-scoped `JSESSIONID` cookies for `/webapps/login` and `/webapps/portal`; DWR calls require the portal-scoped value.
- Portal tabs, lazy `refreshAjaxModule` XML responses, course launcher/menu/content pages, announcements, staff contacts, discussions, assignments/history, My Grades, course tools, group pages, global tools, and DWR plaincalls expose distinct authenticated web contracts.
- Follow-up read-only re-probes confirmed the Courses tab cell id `Courses.label`, IU/Courses module lists and extIds, hidden portal accessibility headings (`heading: null`), empty-text detach anchors, course-list launcher links with an empty `url=` parameter, and the live catalog `#searchForm[name=myForm]` GET `SavedSearch` form plus `#listContainer_datatable` results table (alongside the working POST `NewSearch` flow).
- Course Tools is reached through the observed `launchLink.jsp?tool_id=_9_1` redirect and exposes 19 exact tools with live `toggleForm` hidden fields; direct `/course/tools/settings?dispatch=view` returns an Error page.
- Notification pages have live-like hub/general/per-course/bulk markup: `Edit Notification Settings` hub, 9-control general settings form, 28-row `NF`/`DA`/`MO` matrix with hidden `ORIGINAL`/`TEMP` controls, uppercase `contextType=COURSE` bulk requirement, and an HTTP 200 Error receipt for lowercase/invalid context values.
- DWR re-probes showed `getViewInfo` returns a `java.lang.Throwable` / `Error` exception, while `getUnreadCountViewInfo` and `getEwsViewInfo` require exactly one parameter and return the same exception on zero/two parameters.
- These authenticated web pages are separate from the Learn REST API from ADR 0004.

## Decision

Add an explicit authenticated student web layer to `@hcmiu/blackboard`:

1. **Student client** (`student-client.ts`):
   - `BlackboardStudentClient` extends `BlackboardClient` and reuses its cookie jar, redirect handling, and login guard; it does not reuse or conflate the Learn REST client.
   - Exposes read-only methods for portal tabs/module refresh, course home/content, announcements, staff contacts, discussions, assignments/history, My Grades, course tools, groups, global tools, notification settings, catalog search (`searchCatalog` POST `NewSearch` and `browseCatalog` GET `SavedSearch`), and DWR plaincalls.
   - Selects the longest-path `JSESSIONID` matching `/webapps/portal` for DWR requests.
   - Implements no submit/save/delete/upload/email flows. Forms are returned as descriptors for inspection only.
2. **Authenticated parsers** (`pages/portal.ts`, `pages/course.ts`, `pages/tools.ts`, `pages/controls.ts`, `pages/dwr.ts`):
   - Parse portal tabs/modules and CDATA-wrapped `refreshAjaxModule` fragments, including visible-heading selection and non-visible empty-text detach anchors.
   - Parse course menus/content lists/announcements (context-dependent filters)/contacts/discussions/assignments/grades/live course tools/group sites and generic global tool pages.
   - Parse notification hub/general/per-course/bulk pages, the 28-row notification matrix, and error receipts.
   - Parse DWR request bodies and response callbacks/exceptions with a small data-subset reader; DWR responses are never evaluated as JavaScript.
3. **Synthetic emulator** (`emulator/student-templates.ts`, `emulator/server.ts`, `emulator/state.ts`):
   - Mirrors the observed authenticated student route/markup contracts with synthetic fake data only, including the live-like catalog GET/POST forms/table, 19 course tools/toggle fields, global tool forms/links, notification matrices, and error receipts.
   - Successfully logs in to the portal `_1_1` tab and sets a portal path-scoped `JSESSIONID` (`Path=/webapps/portal`, `HttpOnly`) in addition to login cookies.
   - Serves read-only student pages, refresh XML, catalog search, and DWR callbacks/exceptions; mirrors observed DWR exception behavior, rejects unknown DWR methods with an exception callback, and rejects write POSTs with HTTP 405.
4. **Evidence and hygiene**:
   - Authenticated observations are documented in `docs/research/blackboard.md`; raw authenticated captures, cookies, credentials, and real student PII remain outside the repository.
   - Fixtures, emulator data, and tests use only synthetic values (`*.example.invalid`, demo IDs).
   - Some page bodies/details remain synthetic reconstructions where the live session exposed structure but sparse or empty content.
- Live re-probes superseded earlier synthetic assumptions about portal tab/module names, catalog markup, course-tool count/fields, notification forms/matrices, and DWR exceptions; tests and docs track the latest observed contract.

## Consequences

- Consumers can work with the authenticated student web UI through a typed read-only client while the public/REST/emulator boundaries remain unchanged.
- DWR and form-parsing quirks are isolated behind dedicated parsers and covered by offline tests.
- Future write workflows, if ever authorized, must be designed separately and must not weaken the current read-only student client or emulator guards.
