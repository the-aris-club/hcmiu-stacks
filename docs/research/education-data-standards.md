# Education data standards for the domain model

Research for [#31](https://github.com/the-aris-club/hcmiu-stacks/issues/31) (map [#10](https://github.com/the-aris-club/hcmiu-stacks/issues/10)). Sources read 2027-01-02.

Labels: **confirmed** = stated in the linked primary source; **inferred** = our reading or design advice; **unknown** = not established.

## Answer

1. **Use Edu-API 1.0 as the reference vocabulary for the academic core, but do not copy it as the schema.** It is the 1EdTech standard aimed at higher education, and it has programmes, sub-parts of a course, and an enrolment lifecycle. It became Final on 2026-10-01, so adoption evidence is thin. (confirmed: [Edu-API][edu]; recommendation inferred)
2. **Treat OneRoster 1.2 as an export/import adapter.** It is a K-12 standard with no programme entity, but its gradebook model is public, while the Edu-API one is behind a sign-in. (confirmed: [OneRoster][or], [Edu-API comparison][edu], [OneRoster gradebook][org], [Edu-API Gradebook page][edugb])
3. **Keep our own Class Section entity.** Edu-API has none: a parallel section is another `CourseOffering`, and a lecture/lab split is a `ComponentOffering`. OneRoster calls the section a `Class`. (confirmed: [Edu-API][edu], [OneRoster][orr])
4. **Keep registration separate from enrolment.** Neither standard models a registration request with rounds, adviser approval or prerequisites, and both publish roster data read-only. (confirmed for the published operations: [Edu-API OpenAPI][eduoa], [OneRoster rostering][orr])
5. **LTI 1.3 and QTI 3.0 can come later** if the model reserves the few things listed under "What to reserve now": mainly stable opaque IDs, a gradebook column separate from the assessment, and a tool score separate from the official result. (inferred from the requirements below)
6. **Library gap:** we found no maintained TypeScript library for the LTI *platform* side. Expect to build it on generic OIDC/JOSE libraries. QTI 3 item players exist; OneRoster and Edu-API packages are young or LGPL. (see "Library maturity")

## Status of each specification

| Specification | Status | Label |
| --- | --- | --- |
| OneRoster 1.2 | Final, 19 Sep 2022; scoped to K-12; REST and CSV | confirmed: [OneRoster][or] |
| Edu-API 1.0 core | Final, 1 Oct 2026; presented as successor to LIS and the higher-education counterpart of OneRoster | confirmed: [Edu-API][edu] |
| Edu-API 1.0 Gradebook | Public Candidate Final; text requires sign-in, so **not read** | confirmed status: [Gradebook page][edugb] |
| Edu-API implementation guide | Candidate Final; requires sign-in, **not read** | confirmed status: [guide page][eduimpl] |
| LTI 1.3 core | Final, 16 Apr 2019 | confirmed: [LTI core][lti] |
| LTI Dynamic Registration 1.0 | Candidate Final on the page read (13 Oct 2020) | confirmed: [Dynamic Registration][dr] |
| QTI 3.0 items and tests | Final, 1 May 2022 | confirmed: [QTI information model][qti] |
| QTI 3.0 results reporting | Candidate Final Public, 1 Nov 2022, on the copy read; any later status is unknown | confirmed for that copy: [QTI results][qtirr] |

## Mapping to our concepts

The specification columns are **confirmed** from the [Edu-API specification][edu], [OneRoster rostering][orr] and [OneRoster gradebook][org] models. The last column is **inferred** advice.

| Our concept | Edu-API 1.0 | OneRoster 1.2 | Advice |
| --- | --- | --- | --- |
| Programme | `CollectionTemplate`, type `program` (also major, minor, required, elective collections); nestable | None | Own entity, with versioned curricula. Required and elective blocks map to nested collections |
| Student in a programme | `Enrollment` on a `CollectionOffering` | None | Own entity, separate from section enrolment |
| Course | `CourseTemplate`; `creditsAwarded` is an optional descriptive string | `Course`; `courseCode` required; no credit attribute | Own entity; store credits as numbers and convert on export |
| Course offering (course in a term) | `CourseOffering`, with required template, session and organisation | None; only `Course` and `Class` | Own grouping entity. Do not export it as an extra Edu-API offering |
| Class section (group) | Another `CourseOffering` on the same template | `Class`; one course, one school, one or more terms | Own entity; the unit people enrol in. Export one-to-one |
| Lab or tutorial part | `ComponentOffering`, may be separately enrollable | None | Part of a section, able to have its own roster |
| Term | `AcademicSession`: school year, semester, term, grading period, study period; nestable; dates optional | `AcademicSession`: same list without study period; dates required, end date **exclusive** | Nested terms; convert the end date at the boundary |
| Registration | Not modelled as a request. Offering has `registrationStatus` and seat counts; enrolment has statuses such as `pending` and `onHold` | Not modelled | Own workflow; produces an enrolment when approved |
| Enrolment | Person, role, offering, `isActive`, `enrollmentStatus` (17 predefined values, extensible; includes dropped, withdrawn, onLeave), separate `recordStatus` | User, class, school, role, optional dates; record status only `active` / `tobedeleted` | Keep lifecycle and record status separate. Keep history |
| Grade component | Not in the core; the Gradebook service was not readable | `Category` (optional `weight`) groups `LineItem`s; each line item has exactly one category | Weighted component containing one or more gradebook columns |
| Mark | Not in the core | `Result`: score or text score, status, date; optional `ScoreScale` | Keep raw score, scale and status apart |
| School, department | `Organization`, nestable, free-text type | `Org`, extensible type list; a class must point to a `school` | Nested organisation units |
| Person and role | `Person` has no role; role sits on `Affiliation` or `Enrollment` | `User` carries a list of roles per organisation | Put roles on relationships |

Gaps and traps:

- **Student class (adviser's class).** OneRoster has a `homeroom` class type, but every class still needs a course ([rostering][orr], confirmed). Edu-API could carry it as an `Organization` with `Affiliation`s, where `advisor` is a listed role ([Edu-API][edu], role confirmed, mapping inferred). Keep it as our own entity, unrelated to a class section.
- **No weekly timetable in Edu-API.** An offering has dates and locations, but we found no weekday or period fields. OneRoster has a `periods` list on a class and no weekday field. Own the timetable. ([Edu-API][edu], [rostering][orr]; confirmed from the published attributes)
- **No prerequisite field** was found in Edu-API course templates or OneRoster courses. ([Edu-API schema][educt], [rostering][orr]; confirmed from the published attributes)
- **Identifiers.** An Edu-API `sourcedId` must be pseudonymous and contain no personal data ([Edu-API][edu], confirmed). So do not use a student number as the exchange key; carry it as another identifier (inferred).
- **Line items need dates.** OneRoster requires an assign date and a due date on each line item ([gradebook][org], confirmed), so an exam or participation column needs a rule for filling them (inferred).
- **Certification does not cover programmes.** Edu-API provider certification requires course and component endpoints but not the collection ones ([certification guide][educert], confirmed). A certified partner may not exchange programmes (inferred).
- **Extension.** Edu-API allows `ext:` vocabulary terms and an extensions container; extensions must not be required ([Edu-API][edu], confirmed).

## What LTI 1.3 requires of the platform

A platform can be certified only as LTI Advantage Complete: core, Deep Linking, Names and Roles, and Assignment and Grade Services ([certification guide][lticert], confirmed).

| Requirement (confirmed) | Consequence for the model (inferred) |
| --- | --- |
| The platform is the OpenID provider. Launch is a login request, then a signed `id_token` by form post, with `prompt=none` ([security framework][sec]) | Our identity layer must issue tokens itself, even when sign-in is delegated to university SSO |
| `sub` is unique per issuer, never reassigned, at most 255 ASCII characters ([security framework][sec]). No other attribute may identify the user ([core][lti]) | Immutable opaque user ID; not email or student number |
| A tool has a `client_id` and one or more immutable `deployment_id`s ([core][lti]) | Separate Tool Registration from Tool Deployment, scoped to institution, unit or section |
| The context is optional, but when sent it has a stable ID; context types include course offering, section and group ([core][lti]) | Use the class section, or a merged course site if the university wants one |
| Each placed link has its own `resource_link_id`, which changes on copy to another context ([core][lti]) | Treat a placement as an entity; course copy must issue new IDs |
| Role URIs, including teaching assistant as a sub-role of instructor ([core][lti]) | Map roles through a table; keep our own role names |
| Roster service returns user ID and roles at minimum; other attributes need the platform's consent ([Names and Roles][nrps]) | Per-tool data-sharing policy; send the minimum by default |
| With the full line item scope, tools can create, read, update and delete line items; filters on link, resource and tag must work ([grade services][ags]) | A gradebook column needs an owner tool, resource ID, tag, optional placement and a positive maximum |
| Scores carry activity status, grading status and a timestamp. An older score must not overwrite a newer one, and scores above the maximum must be supported ([grade services][ags]) | Store the last tool score with its timestamp, apart from the result |
| The platform decides the result; an instructor may override it ([grade services][ags]) | Three layers: tool score, gradebook result, official published mark |
| Deep Linking can return links that include a line item ([Deep Linking][dl]) | Content items need a type for an external tool link |

## What QTI 3.0 requires of the model

QTI covers items, tests and result reports, with XML as the recommended exchange format ([overview][qtio], confirmed).

| Requirement (confirmed) | Consequence for the model (inferred) |
| --- | --- |
| Items and tests have their own identifiers; a test refers to items and may use one item more than once ([information model][qti]) | Question bank independent of any course; a test holds references, each with its own ID |
| Tests contain parts, which arrange items into sections. Parts set navigation and submission modes; time limits and session control are optional ([information model][qti]) | Do not assume a flat list of questions |
| Responses and outcomes are typed variables; outcomes can be scored by a human or a machine ([information model][qti]) | Store responses and outcomes as named, typed values, not one score column |
| An item that looks the same but scores differently is a different item ([information model][qti]) | Version items, and pin the version used by each attempt |
| Result reports hold dated test and item results; item results carry a session status; session identifiers are optional ([results][qtirr]) | Keep an Attempt with per-item records |
| `qti-weight` scales item outcomes within a test ([information model][qti]) | Keep this separate from course grade weights |

OneRoster 1.2 also defines assessment line items and results for detailed test scores, separate from ordinary line items ([gradebook][org], confirmed).

## What to reserve now

All inferred from the sections above, except where marked.

1. An immutable opaque ID on every shared entity, plus a table of external identifiers by system and type.
2. Last-modified time and a soft-delete record status on shared entities, separate from business status. Edu-API delta certification relies on last-modified ([certification guide][educert], confirmed).
3. Roles on relationships: organisation affiliation and section enrolment.
4. A chain for marks: grade component, gradebook column, result, official mark. An assessment or external tool *feeds* a column and is not the column.
5. Content placement as an entity, so an external tool link is another content type.
6. Assessment content, test, attempt and mark as four separate things. Keep original QTI XML beside any internal form, so that unsupported features survive.
7. Standards mapping in adapter packages. Keep names such as `sourcedId` and `lineItem` out of the core.

Not needed now: LTI endpoints, a QTI engine, or certification.

## Library maturity (TypeScript)

Versions are from the npm registry; stars, dates and licences are from GitHub or npm, read 2027-01-02. Suitability is inferred.

| Library | Evidence (confirmed) | Fit |
| --- | --- | --- |
| [ltijs][ltijs] 7.0.7 | Apache-2.0, 373 stars, active; TypeScript-first rewrite in v7 | **Tool side only**; useful as a test tool |
| [@lti-tool/core][ltitool] 1.3.4 | MIT, 8 stars, created Oct 2025 | **Tool side only** |
| [lti-advantage-platform][ltiplat] | JavaScript platform implementation; 7 stars; last push Dec 2022; no licence detected | Do not use |
| [OAT lib-lti1p3-core][oat] | Platform and tool; PHP; GPL-2.0; active | Reference for behaviour only |
| [oidc-provider][oidc] 9.16.4 | MIT; README reports OpenID certification including implicit, form post and third-party-initiated profiles | Candidate base for the platform; needs a spike for LTI claims |
| [jose][jose] 6.3.2 | MIT, TypeScript types, about 1.09 billion downloads last month | Good base for tokens and key sets |
| [@longsightgroup/oneroster][lsor] 0.4.1 | MIT; created Jun 2026; one contributor; CSV, REST clients and provider routes; targets Node 24+ | Promising; pin it behind an adapter; check it under Bun |
| [@universis/one-roster][unior] 2.31.12 | LGPL-3.0-or-later; since 2022; middleware for the Universis project | Reference, or use after a licence check |
| [@universis/eduapi][uniedu] 1.27.3 | LGPL-3.0-or-later; since Sep 2025; last release 16 Sep 2026, before the Final date | The only npm Edu-API package found; conformance to Final unknown |
| [mock-eduapi][mock] | Node mock provider; GPL-3.0; its documented base path differs from the Final one | Testing ideas only |
| [qti3-item-player][amp] 1.2.1 | MIT; JavaScript, no bundled types declared; README reports QTI 3 Basic and Advanced delivery certification | Lowest-risk item player on certification evidence |
| [qti3][qti3] 0.15.0 | MIT; TypeScript core, web component and React adapter; created May 2026; one contributor; items only, the host supplies the test runner | Best technical fit; young and single-maintainer |
| [@citolab/qti-components][cito] 9.6.2 | GPL-3.0; active; README still shows a work-in-progress badge | Only if the project's licence allows GPL |

"No TypeScript LTI platform library" rests on npm and GitHub searches, so it is **inferred**, not proof of absence. Generating Edu-API types from the published [OpenAPI file][eduoa] is an alternative to a library; check the licence first.

**Licence and naming.** 1EdTech grants a royalty-free licence to build products on its specifications, requires attribution, does not grant a right to modify its documents, and says it alone grants compliance designations ([specification licence][lic], confirmed). So avoid the words "certified" or "compliant" until certified, and get advice before committing copied or transformed 1EdTech schemas (inferred). 1EdTech presents certification as a member activity ([certification page][certp], confirmed); the cost for this project is unknown.

## Open questions for the university

1. Is a course offering administered separately from its groups, or is the group the only administrative unit? Are labs registered separately from lectures?
2. Should parallel groups of one course share one online course site?
3. Which grade components exist, who sets the weights, and can they differ by course, group or year?
4. Which grading scales are official, and who owns the conversion and rounding rules?
5. Which enrolment states must be recorded (for example dropped, withdrawn, postponed, grade I, retake)? Which appear on the transcript?
6. What kinds of term exist, and can a class span more than one?
7. Is a curriculum fixed per intake? How are equivalent or replacement courses recorded?
8. Is there a stable person identifier across Edusoftweb, Blackboard and email, including for people who return or change programme?
9. Which external tools need to launch from the platform, and what personal data may each receive?
10. Are there question banks to migrate, and in which formats?
11. Does any partner or authority require OneRoster, Edu-API or 1EdTech certification? Is HCMIU or VNU-HCM a 1EdTech member, with access to the Edu-API Gradebook draft?

## Limits of this research

- The Edu-API Gradebook specification, the Edu-API implementation guide and the QTI certification guide were not readable without a 1EdTech sign-in. We did not sign in.
- Libraries were judged from registries, repositories and READMEs. No library code was run.

[or]: https://www.imsglobal.org/spec/oneroster/v1p2
[orr]: https://www.imsglobal.org/sites/default/files/spec/oneroster/v1p2/rostering-informationmodel/OneRosterv1p2RosteringService_InfoModelv1p0.html
[org]: https://www.imsglobal.org/sites/default/files/spec/oneroster/v1p2/gradebook-informationmodel/OneRosterv1p2GradebookService_InfoModelv1p0.html
[edu]: https://standards.1edtech.org/edu-api/specifications/standards/v1p0
[eduoa]: https://purl.imsglobal.org/spec/eduapi/v1p0/schema/openapi/eduapi_v1p0_openapi3.json
[educt]: https://purl.imsglobal.org/spec/eduapi/v1p0/schema/json/eduapi_v1p0_coursetemplate-jsonschema1.json
[educert]: https://standards.1edtech.org/edu-api/specifications/standards/v1p0/cert
[edugb]: https://standards.1edtech.org/edu-api/specifications/standards/v1p0/services/gradebook/v1p0
[eduimpl]: https://standards.1edtech.org/edu-api/guides/standards/v1p0/impl
[lti]: https://www.imsglobal.org/spec/lti/v1p3/
[lticert]: https://www.imsglobal.org/spec/lti/v1p3/cert/
[ags]: https://www.imsglobal.org/spec/lti-ags/v2p0/
[nrps]: https://www.imsglobal.org/spec/lti-nrps/v2p0/
[dl]: https://www.imsglobal.org/spec/lti-dl/v2p0/
[dr]: https://www.imsglobal.org/spec/lti-dr/v1p0
[sec]: https://www.imsglobal.org/spec/security/v1p0/
[qti]: https://www.imsglobal.org/sites/default/files/spec/qti/v3/info/index.html
[qtio]: https://www.imsglobal.org/spec/qti/v3p0/oview
[qtirr]: https://www.imsglobal.org/sites/default/files/spec/qti/v3/rr-bind/index.html
[lic]: https://www.imsglobal.org/speclicense.html
[certp]: https://www.1edtech.org/certification/get-certified
[ltijs]: https://github.com/Cvmcosta/ltijs
[ltitool]: https://github.com/lti-tool/lti-tool
[ltiplat]: https://github.com/manpreet-compro/lti-advantage-platform
[oat]: https://github.com/oat-sa/lib-lti1p3-core
[oidc]: https://github.com/panva/node-oidc-provider
[jose]: https://www.npmjs.com/package/jose
[lsor]: https://github.com/LongsightGroup/oneroster
[unior]: https://www.npmjs.com/package/@universis/one-roster
[uniedu]: https://www.npmjs.com/package/@universis/eduapi
[mock]: https://github.com/3iPunt/mock-eduapi
[amp]: https://github.com/amp-up-io/qti3-item-player
[qti3]: https://github.com/QFlowLearn/qti3
[cito]: https://github.com/Citolab/qti-components
