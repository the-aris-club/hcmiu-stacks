# Coverage matrix

Every feature by system and role (ticket #5). Evidence labels are defined in [GLOSSARY.md](../GLOSSARY.md). Writes are locked by default ([ADR 0006](adr/0006-write-lock-and-all-role-scope.md)).

2027-01-02 read-only capture: one login per system with the owner's Student account, fetched with this repo's clients and inventoried with REA as `ev_0b2f128f400ce724eb0df5f74767d13b79975e11b7a3446ec0fd9f936244b76b`. That ID digests the saved files; it is not a browser-level capture. Raw files stay outside the repository.

## Edusoft

| Feature | Role | Evidence | Code | Status |
| --- | --- | --- | --- | --- |
| Login, logout, menu, home, news, about | Student | Observed | `client.ts`, `pages/` | Done |
| Schedule, grades, midterm and final exams | Student | Observed | `client.ts` | Done |
| Curriculum, prerequisites, tuition, e-invoice | Student | Observed (invoice rows synthetic) | `client.ts` | Done |
| Profile, notifications, feedback | Student | Observed shell; saved results inferred | `client.ts` | Done |
| Registration: catalog, filters, selection rules | Student | Observed | `registration/` | Done |
| Registration save/delete, profile and password save, feedback submit | Student | Inferred/synthetic, never run live | `client.ts` (needs `allowWrites`) | Done against emulator |
| Schedule to ICS | Student | Slot dates observed; period clock times unknown | `ics.ts` | Done; caller supplies period times |
| Any lecturer feature | Instructor | Unknown: no account, no public source found | none | Blocked on evidence |
| Any staff or admin feature | Administrator | Unknown: no account, no public source found | none | Blocked on evidence |

## Blackboard web (Student)

| Feature | Evidence | Code | Status |
| --- | --- | --- | --- |
| Public landing, login, guest, catalog | Observed | `public-client.ts` | Done |
| Portal, course list, course home, content | Observed | `student-client.ts` | Done |
| Announcements, staff, discussions, assignments, My Grades, tools, groups | Observed | `student-client.ts` | Done |
| Tasks, address book, personal info, goals, email form, notification settings | Observed page, generic parsing only | `fetchTool` | Done as descriptors |
| User directory | Not re-captured (other people's data) | `fetchTool` | Generic only |
| Calendar events and ICS | Observed JSON | `fetchCalendarEvents`, `calendarToIcs` | Done |
| Calendar subscription feed URL | Endpoint seen in JS; may mint a token | none | Unknown |
| Course file download | Link observed; response inferred (nothing downloaded live) | `downloadFile` | Done against emulator |
| Submit assignment, post discussion, send email, change settings | Unknown: no request captured | none | Blocked on evidence |

## Blackboard REST (all roles)

All operations of Anthology's published Learn spec are callable with `rest.call()` / `rest.download()` and routed in the emulator. Typed wrappers exist for the core read resources. Evidence for every row is **inferred**: HCMIU runs 3900.13 and the spec is newer, no REST key exists, and entitlements decide which role may call what. The emulator's generic behaviour is **synthetic** and enforces no roles. Per-operation fixtures do not exist; one test checks every route.

| Spec tag | Read | Write |
| --- | ---: | ---: |
| SIS Logs | 1 | 0 |
| adaptive release | 6 | 12 |
| announcements | 2 | 3 |
| attempt receipt | 2 | 0 |
| attendance | 6 | 11 |
| calendar | 3 | 3 |
| column exceptions | 1 | 3 |
| content collection resources | 3 | 0 |
| content file attachments | 3 | 2 |
| content group assignments | 2 | 2 |
| content resources | 3 | 0 |
| content review | 1 | 1 |
| content | 5 | 6 |
| course announcements | 2 | 3 |
| course assessments | 2 | 3 |
| course categories | 5 | 5 |
| course grade attempts | 3 | 2 |
| course grade notations | 2 | 3 |
| course gradebook categories | 2 | 0 |
| course grades | 14 | 12 |
| course grading periods | 2 | 3 |
| course group users | 2 | 2 |
| course groups | 5 | 7 |
| course memberships | 3 | 3 |
| course messages | 3 | 3 |
| course toc | 1 | 1 |
| courses | 6 | 6 |
| data sources | 2 | 3 |
| deprecated - course grades | 7 | 4 |
| deprecated - course group users | 2 | 2 |
| deprecated - course groups | 2 | 3 |
| deprecated - courses | 4 | 7 |
| discussions | 5 | 7 |
| goals | 11 | 0 |
| institutional hierarchy administrators | 2 | 2 |
| institutional hierarchy | 8 | 10 |
| lti | 4 | 6 |
| oauth | 2 | 1 |
| performance dashboard | 1 | 0 |
| performance scale | 1 | 0 |
| proctoring | 2 | 0 |
| pronouns | 1 | 3 |
| roles | 6 | 0 |
| rubric associations | 3 | 3 |
| rubric evaluations | 4 | 2 |
| rubrics | 2 | 3 |
| sessions | 2 | 0 |
| system | 4 | 0 |
| terms | 3 | 3 |
| uploads | 1 | 1 |
| users | 7 | 5 |
| utilities | 0 | 1 |

## Candidates from the repository survey (#3)

| Candidate | Outcome |
| --- | --- |
| Postback error types, diagnostic redaction, secret scanner, loopback test guard | Done. Server error texts for postback rejection are inferred |
| ICS calendar, content download | Done, see above |
| CAS/SSO | Not needed for this account: native login works |
| Legacy/mobile API | Unknown, not probed |
| Session-expired vs no-access | Unknown: needs an inaccessible resource |
| Registration capacity and conflict signals | Unknown: not checked in an open registration window |
| AjaxPro date drift | No date arguments observed; unchanged |
