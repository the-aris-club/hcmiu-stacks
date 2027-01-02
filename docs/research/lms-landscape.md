# LMS architecture landscape (read 2027-01-02)

Research for [#30](https://github.com/the-aris-club/hcmiu-stacks/issues/30), part of map [#10](https://github.com/the-aris-club/hcmiu-stacks/issues/10). Platforms: Moodle, Canvas, Open edX, Sakai, ILIAS and, briefly, Frappe LMS (open source); Blackboard Learn and D2L Brightspace (commercial).

Labels: **confirmed** = the cited source says it or the cited code shows it; **inferred** = our reading of confirmed facts; **unknown** = not established. "Search excerpt" marks a source we could only read through a search result, because the site refuses automated fetches.

## Answer

1. **Common shape (inferred from the table).** Most platforms place courses under an organisation tree, attach roles to points in that tree, and extend through in-process plugins, LTI/REST, or both. They differ most in how tightly extensions are bound to internals.
2. **The best-documented open-source weakness is erosion of boundaries.** Open edX, ILIAS and Sakai maintainers each describe it in their own repositories: apps reaching into other apps' internals, assessment logic mixed with UI, several generations of UI framework in one codebase. Moodle is still migrating old callbacks and JavaScript.
3. **Other evidenced weaknesses:** scattered permission checks (Open edX), tenancy that is absent from or bolted onto the open core (Open edX; Moodle on weaker evidence), fragile timed-assessment submission (Sakai, ILIAS), hard self-hosting (Open edX, Canvas, Frappe), and dependence on one vendor (Canvas).
4. **Canvas is a live warning.** The public `master` and `prod` branches have no commit after 2026-04-30, and several major features were never open.
5. **Recommended architecture:** a modular monolith in one repository, with module boundaries enforced in CI from the first commit; one policy module for authorization; a tenant key on every record; an append-only attempt log for assessment; a small versioned extension contract; one composed frontend.
6. **Candidate advantage:** academic portal and LMS on one domain model. This is a hypothesis about HCMIU's need, not a proven gap in every product.

**Time-sensitive for HCMIU.** Anthology's end-of-life page says all Original-view Blackboard courses became read-only on 2027-01-01 and convert to Ultra on 2028-01-01 ([source](https://help.anthology.com/blackboard/administrator/en/configure-blackboard/original-course-view-end-of-life.html), confirmed). The page does not say how this applies to self-hosted sites. The IU guide describes Original view ([public-sources.md](public-sources.md)), and the observed build is 3900.13 ([GLOSSARY.md](../../GLOSSARY.md)) while the vendor's January 2027 release, due in production on 7 January, is [4001.9](https://help.anthology.com/blackboard/administrator/en/whats-new/january-2027-release-notes--4001-9-.html). We infer HCMIU is not on the continuously updated service, so the dates may not apply. Ask the university.

## Comparison

| | Domain and hierarchy | Extensibility | Permissions | Assessment | Scale and tenancy |
| --- | --- | --- | --- | --- | --- |
| **Moodle** (GPL-3.0) | Context tree: system, category, course, module, block [1] | 50+ in-process plugin types [2]; typed hooks since 4.3 [3] | Capabilities per role, overridable down the tree [1] | Question *type* and question *behaviour* are separate plugins around one engine [4] | Tenancy is a Workplace feature (search excerpt) [5] |
| **Canvas** (AGPL-3.0) | Root account, sub-accounts, courses, sections, terms [6] | LTI, REST, in-repo gems [7] | Role overrides resolved along the account chain, cached in layers [8] | Classic quizzes open; New Quizzes closed [9] | Accounts as tenants, sharding with Switchman [7]; cost-based API throttling [10] |
| **Open edX** (AGPL-3.0) | Course, section, subsection, unit, block [11] | XBlock, Django plugins, events and filters [12] | Several parallel systems; moving to one Casbin-based package [13] | Problem logic inside XBlocks; grading split into its own subsystem [11] | Modular monolith, separate services, micro-frontends [14]; tenancy by third-party plugin [15] |
| **Sakai** (ECL-2.0) | Sites, tools, shared Kernel services [16] | Tools built on the Kernel [16] | Kernel authorization service [16] | Samigo | unknown |
| **ILIAS** (GPL-3.0) | Components with named authorities [17] | Plugins may replace UI factory and renderer [18] | not verified | Test and question pool, under long refactoring [19] | unknown |
| **Blackboard Learn** | Institutional hierarchy nodes; courses, tools and admins attach to nodes [20] | REST and LTI; Building Blocks cannot appear in Ultra [21] | System, course and institution roles are separate; privileges add up [22] | not verified | Service is stateless with frequent releases [21] |
| **D2L Brightspace** | Generic typed org units with multiple parents [23] | Versioned REST with published deprecation [23] | not verified | not verified | unknown |

Cells are confirmed unless marked. Licences come from each repository's GitHub metadata.

[1] [Access API](https://github.com/moodle/devdocs/blob/main/docs/apis/subsystems/access.md). [2] [Plugin types](https://github.com/moodle/devdocs/blob/main/docs/apis/plugintypes/index.md). [3] [Hooks API](https://github.com/moodle/devdocs/blob/main/docs/apis/core/hooks/index.md). [4] [Questions API](https://github.com/moodle/devdocs/blob/main/docs/apis/subsystems/question/index.md). [5] [Multi-tenancy](https://docs.moodle.org/503/en/Multi-tenancy). [6] [account.rb](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/app/models/account.rb). [7] [AGENTS.md](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/AGENTS.md). [8] [role_override.rb](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/app/models/role_override.rb). [9] [Canvas FAQ](https://github.com/instructure/canvas-lms/wiki/FAQ). [10] [Throttling](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/doc/api/throttling.md). [11] [ADR 0006](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0006-role-of-xblock.rst). [12] [OEP-50](https://github.com/openedx/openedx-proposals/blob/master/oeps/architectural-decisions/oep-0050-hooks-extension-framework.rst). [13] [OEP-66](https://github.com/openedx/openedx-proposals/blob/master/oeps/best-practices/oep-0066-bp-authorization.rst). [14] [README](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/README.rst). [15] [eox-tenant](https://github.com/eduNEXT/eox-tenant). [16] [Sakai AGENTS.md](https://github.com/sakaiproject/sakai/blob/0b6b80aa486ec0b437b67546cfb5e4ce6d83046e/AGENTS.md). [17] [Maintenance](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/docs/development/maintenance.md). [18] [UI plugins](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/docs/development/ui-plugin-manipulations.md). [19] [Test roadmap](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/components/ILIAS/Test/ROADMAP.md). [20] [Institutional hierarchy](https://help.anthology.com/blackboard/administrator/en/system-management/institutional-hierarchy.html). [21] [Building Blocks and SaaS](https://docs.blackboard.com/docs/archive/b2/resources/archive-b2-resources-moving_to_saas) (archived page). [22] [Roles and privileges](https://help.anthology.com/blackboard/administrator/en/user-management/roles-and-privileges.html). [23] [Org units](https://docs.valence.desire2learn.com/res/orgunit.html).

## Documented weaknesses

### Boundaries that were not enforced

- **Open edX:** apps intruded into each other's internals until the monolith became hard to understand and change. The remedy was one public `api.py` per app, with models kept private ([ADR 0002](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0002-inter-app-apis.rst), confirmed). An import linter exists, but OEP-49 describes it as opt-in ([OEP-49](https://github.com/openedx/openedx-proposals/blob/master/oeps/best-practices/oep-0049-django-app-patterns.rst), confirmed).
- **Open edX content store:** many features read course content through one shared, complex store, causing bugs and performance problems. New features must instead copy what they need into their own models at publish time ([ADR 0011](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0011-limit-modulestore-use-in-lms.rst), confirmed).
- **ILIAS assessment:** the roadmap attributes much of its difficulty to logic mixed with GUI code and to very large base classes. Separating the test player from questions is still a long-run goal ([roadmap](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/components/ILIAS/Test/ROADMAP.md), confirmed).
- **Sakai:** contributor guidance lists JSF, Wicket, Velocity, RSF, Thymeleaf and Lit in one codebase ([AGENTS.md](https://github.com/sakaiproject/sakai/blob/0b6b80aa486ec0b437b67546cfb5e4ce6d83046e/AGENTS.md), confirmed).

### Extension points that were too free

- **XBlock:** extensions could compute basic facts such as maximum score by any means, including network calls. The cost of basic queries varied by about six orders of magnitude, and one bad block could break a whole request. Grading and scheduling were later split out and fed by pushed data ([ADR 0006](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0006-role-of-xblock.rst), status Proposed, confirmed).
- **ILIAS:** plugins can replace the UI factory and renderer, and the docs warn they can remove whole components or cause endless recursion ([UI plugins](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/docs/development/ui-plugin-manipulations.md), confirmed).
- **Blackboard:** Building Blocks that used private APIs could break between versions, and can never show content in Ultra courses ([archived vendor page](https://docs.blackboard.com/docs/archive/b2/resources/archive-b2-resources-moving_to_saas), confirmed).
- **Moodle:** typed hooks are replacing `lib.php` callbacks, and both forms can coexist in a plugin during migration ([Hooks API](https://github.com/moodle/devdocs/blob/main/docs/apis/core/hooks/index.md), confirmed).

### Permissions that are hard to reason about

- **Open edX:** checks are spread over decorators, inline role tests and view code, which its 2026 decision says creates security gaps ([ADR 0026](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0026-standardize-permission-classes.rst), confirmed). OEP-66 says the replacement package covers only content libraries so far ([OEP-66](https://github.com/openedx/openedx-proposals/blob/master/oeps/best-practices/oep-0066-bp-authorization.rst), confirmed).
- **Moodle:** the nearest setting wins within a role, results combine across roles, and one "prohibit" anywhere on the path denies everything ([accesslib.php](https://github.com/moodle/moodle/blob/a8cfae9d7aa3eab9c4771e5f667eef0f60c92b2c/public/lib/accesslib.php#L788), confirmed from code). Powerful, but explaining a given denial needs every role and every level (inferred).

### Assessment integrity

- **Sakai:** a fix merged on 2026-12-10 makes timed browser saves and server finalization share one row lock, and commits answers, total and state together ([PR 15531](https://github.com/sakaiproject/sakai/pull/15531), confirmed). The race between autosave and timeout is therefore a present-day problem in a mature product (inferred).
- **ILIAS:** the 2026 roadmap still lists a redesign of how participant input is saved during a test run ([roadmap](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/components/ILIAS/Test/ROADMAP.md), confirmed).
- **Moodle gradebook:** tracker items report slow regrading in very large courses and a later infinite regrade loop ([MDL-51498](https://moodle.atlassian.net/browse/MDL-51498), [MDL-64609](https://moodle.atlassian.net/browse/MDL-64609); search excerpts). They were reported fixed in the 2.8/2.9 and 3.5/3.6 lines. Whether current versions suffer is unknown.

### Data integrity

- **Moodle:** the base schema generator has foreign-key creation switched off and builds plain indexes instead ([sql_generator.php](https://github.com/moodle/moodle/blob/a8cfae9d7aa3eab9c4771e5f667eef0f60c92b2c/public/lib/ddl/sql_generator.php#L89), confirmed from code). The MySQL, PostgreSQL and SQL Server generators do not override it (confirmed from code). Referential integrity then rests on application code (inferred).

### Multi-institution use

- **Open edX:** the eox-tenant plugin manages several organisations in one instance. A December 2026 audit issue lists lost concurrent writes and advises one request thread per worker ([issue 265](https://github.com/eduNEXT/eox-tenant/issues/265), confirmed that the issue says so; it is open and its severities were awaiting maintainer review).
- **Moodle:** multi-tenancy is documented for Workplace, which is sold through partners ([docs](https://docs.moodle.org/503/en/Multi-tenancy_Tenants), search excerpt).

### Frontend fragmentation

- **Open edX:** fully independent micro-frontends gave teams speed, but produced inconsistent versions, repeated downloads, full page reloads and heavy dependency upkeep. The accepted direction is one shell composed at build time with shared dependencies ([OEP-65](https://github.com/openedx/openedx-proposals/blob/master/oeps/architectural-decisions/oep-0065-arch-frontend-composability.rst), confirmed).
- **Migrations last years:** open tickets retire [Studio](https://github.com/openedx/openedx-platform/issues/36275) (2025) and [LMS](https://github.com/openedx/openedx-platform/issues/38921) (2026) legacy frontends. Moodle has been moving off YUI since 2.9 ([YUI guide](https://github.com/moodle/devdocs/blob/main/docs/guides/javascript/yui/index.md)), and its new React build still runs beside AMD and YUI ([build tools](https://github.com/moodle/devdocs/blob/main/docs/guides/javascript/react/buildtools.md)) (all confirmed).

### Running it yourself

- **Open edX:** its README says installation is not simple and strongly recommends a service provider ([README](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/README.rst), confirmed).
- **Canvas:** production needs Ruby, Node, PostgreSQL, Redis, Apache/Passenger, a job daemon and a separate editor service, with 8 GB RAM recommended ([guide](https://github.com/instructure/canvas-lms/wiki/Production-Start), confirmed).
- **Frappe LMS:** open user reports say the official image lacked the LMS app and the documented deployment failed ([2350](https://github.com/frappe/lms/issues/2350), [2467](https://github.com/frappe/lms/issues/2467); confirmed as reports, not reproduced).

### Stewardship

- **Canvas, closed parts:** New Quizzes, MasteryPaths, DocViewer, New Analytics, SCORM import, Catalog and SIS integrations are not open. Contributors sign an agreement so the vendor can dual-license ([FAQ](https://github.com/instructure/canvas-lms/wiki/FAQ), confirmed).
- **Canvas, stalled code:** the latest commits on [master](https://github.com/instructure/canvas-lms/commits/master) and [prod](https://github.com/instructure/canvas-lms/commits/prod) are dated 2026-04-30 (confirmed). The vendor reported an intrusion detected on 2026-04-29 and a second on 2026-05-07 ([incident page](https://www.instructure.com/incident_update), confirmed). In an October 2026 [community thread](https://community.instructure.com/en/discussion/667478/canvas-no-longer-open-source-software), a reply speaking for the company said an open-source update would come later and that other post-incident work had priority (confirmed). That suggests the incident caused the pause (inferred). Whether publication resumes is unknown.
- **Canvas, attack path:** the vendor describes stored XSS in support tickets and discussions leading to stolen tokens ([customer FAQ](https://www.instructure.com/incident-update/customers), confirmed). Public code may lack later fixes (inferred), so avoid it as a code base without a security review.
- **ILIAS:** PHP 8 support doubled the ILIAS 8 release cycle, and the board concluded the product cannot simply keep growing ([2023 strategy](https://github.com/ILIAS-eLearning/ILIAS/blob/8433dc817f2d3b40b40216f682057761b2e27274/docs/development/tb-strategy.md), confirmed).
- **Open edX:** feature growth since 2012 made releases and adoption harder, so the project defined a core product and extension tiers ([OEP-57](https://github.com/openedx/openedx-proposals/blob/master/oeps/processes/oep-0057-proc-core-product.rst), confirmed).

## What they do well

- **Moodle:** the split between question type and question behaviour; a [three-stage deprecation policy](https://github.com/moodle/devdocs/blob/main/general/development/policies/deprecation/index.md); [published support dates](https://moodledev.io/general/releases), with LTS 5.3 secured to October 2029; explicit [rules on which components may call each other](https://github.com/moodle/devdocs/blob/main/general/development/policies/component-communication/index.md).
- **Canvas:** SIS import can abort when it would delete more than a set share of a term's records ([SIS CSV](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/doc/api/sis_csv.md)); API limits are based on request cost.
- **Open edX:** decisions live beside the code; [every component needs a named maintainer](https://github.com/openedx/openedx-proposals/blob/master/oeps/processes/oep-0055-proc-project-maintainers.rst).
- **ILIAS:** separate authorities for concept, code and test cases in each component.
- **Blackboard and D2L:** administration delegated by hierarchy node (Blackboard); org units with more than one parent (D2L).

All confirmed from the linked or numbered sources.

## Lessons for a very large, multi-contributor codebase

These are recommendations inferred from the evidence above.

| Lesson | Rule to adopt | Learned from |
| --- | --- | --- |
| Boundaries decay unless a machine checks them | One repository of modules; each exports one public API; CI rejects deep imports and cross-module table access from day one | Open edX ADR 0002, OEP-49 |
| Start as a modular monolith | Extract a service only for a proven need such as isolation or load; justify each new module in writing | Open edX [ADR 0014](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/docs/decisions/0014-justifying-new-apps.rst), OEP-65 |
| Separate authoring from delivery | Publishing a course emits an event; each consumer keeps its own read model | Open edX ADR 0011 |
| Extensions declare facts, they do not compute them in the request path | Typed events and filters, timeouts, no access to private tables, LTI for untrusted tools | XBlock, Building Blocks, ILIAS |
| One authorization module | Permissions named by module, roles scoped to a node, a deny-by-default check, and an "explain this decision" tool | Open edX ADR 0026, Moodle |
| Tenancy cannot be added later cheaply | Tenant key on every row, job, cache key, file and event; cross-tenant tests in CI | eox-tenant |
| Treat an attempt as a log | Append-only answers with server time; idempotent submit; finalization and score in one transaction | Sakai, ILIAS |
| Database enforces integrity | Foreign keys and constraints on by default | Moodle |
| One composed frontend | Shared shell, design system and dependency versions; domain teams own routes, not separate apps | OEP-65 |
| Finish migrations | A new framework needs an ADR, an owner and a removal date for the old one | Sakai, Moodle, Open edX |
| Govern scope and ownership | Tiers (kernel, bundled, official, community); a named owner per module; published LTS and deprecation windows | OEP-55, OEP-57, ILIAS, Moodle |
| Avoid a single-vendor open core | Everything needed to run a university stays open; decide on a contributor agreement with the licence | Canvas |

**Conflict to settle in the map:** it plans several web frontends on subdomains. OEP-65 shows the cost of fully independent ones. Subdomains can stay, but should be built from one shell and one dependency set.

## Candidate advantages

All are hypotheses to test with users, ordered by our view of strength.

1. **Portal and LMS share one model.** Canvas expects student data to arrive from a separate SIS as files or through integrations ([SIS CSV](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/doc/api/sis_csv.md), confirmed). One source of truth for registration, rosters, grades and advising would remove that synchronisation. We did not survey open-source student information systems here.
2. **Trustworthy exams.** No lost answers, visible save state, a replayable attempt history. Publish failure tests as proof.
3. **Multi-institution in the open core,** with delegated administration by faculty or department.
4. **Permissions staff can understand,** including why access was refused.
5. **Runs in one command,** with tested upgrades and backup. This matters for universities without a platform team.
6. **Safe for student contributors:** enforced boundaries, synthetic data, small modules with owners.
7. **Vietnamese academic rules as configuration,** not code forks. The rules must come from the university.

Not advantages on this evidence: plugin count ([over 370](https://github.com/moodle/devdocs/blob/main/general/development/policies/component-communication/index.md) ship with Moodle alone) or "modern UI" alone (Open edX already uses React micro-frontends and Moodle is adding React).

## Limits of this research

- No hands-on testing, load testing or user interviews. Nothing here ranks performance between products.
- docs.moodle.org (CAPTCHA) and the Jira trackers could not be read automatically. Claims from them are marked as search excerpts and should be checked by a person in a browser.
- Evidence is uneven: projects that publish their problems, especially Open edX, look worse than quieter or commercial ones.
- Chamilo, OpenOLAT and student information systems were not assessed.

## Open questions

For the university:

1. Is Blackboard self-hosted or vendor-hosted, and has Anthology confirmed how the Original-view end of life applies? When does the contract end?
2. Are any Blackboard courses already in Ultra view?
3. Which Building Blocks, LTI tools and integrations are in use?
4. Which assessment features are used for graded work, and are final exams ever taken online?
5. What are the peak concurrent users for registration and for online tests?
6. How are schools and departments organised, and which administrative tasks may be delegated to them?
7. Can one course belong to more than one school or programme?
8. Must each institution's data be physically separate, and where may it be hosted?
9. Who would operate the platform, and with what infrastructure?

For the project:

1. Does tenancy mean one shared deployment for many universities, one deployment each, or both?
2. Is third-party code allowed in-process, or only through LTI, API and events?
3. Which licence and contributor agreement? See the stewardship findings above.
