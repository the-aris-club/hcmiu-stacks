# Open-source LMS and SIS licences and reusable interfaces

Research for [issue 29](https://github.com/the-aris-club/hcmiu-stacks/issues/29), read 2027-01-02. Licence files were read in the repositories; links are pinned to the commit read. Labels: **confirmed** (seen in the cited source), **inferred** (our reading), **unknown**. This is an engineering reading of licences, not legal advice.

## Answer

1. **The project licence decides which interfaces can be cloned.** Copying Canvas or Open edX screens makes the combined work AGPL-3.0. Copying Moodle LMS, Chamilo, ILIAS or Gibbon screens needs GPL-3.0, or AGPL-3.0 with the copied parts staying GPL. Apache-2.0, ECL-2.0 and MIT sources (Moodle App, Paragon, Instructure UI, Sakai, OpenOlat, Artemis) leave the choice open.
2. **Recommendation: license the platform AGPL-3.0, and adapt the Open edX learner frontends with the Paragon design system.** They are actively maintained React code, split into small apps, with Vietnamese strings. Use the Moodle App as the mobile reference: it is Apache-2.0 and has a WCAG 2.2 AA accreditation.
3. **If the owner wants a permissive licence,** do not copy screens from Canvas, Open edX, Moodle LMS or Chamilo. Use Paragon or Instructure UI components, and adapt screens from the Moodle App.
4. **Canvas has the broadest interface but its public source looks stalled.** The newest commit on public `master` is dated 2026-04-30, while Instructure published deploy notes for a 2026-06-03 release. The reason is unknown.
5. **No SIS surveyed is a good interface to clone.** openSIS Classic is GPL-2.0 only, which is incompatible with both GPL-3.0 and AGPL-3.0. Academic-portal screens (registration, timetable, fees, transcript) should be designed on the chosen design system.
6. **Accreditation does not transfer.** Whatever is cloned, our modified version needs its own WCAG 2.2 AA testing.

## Licence and UI technology per repository

All licences in this table are **confirmed** from the linked file. File counts and versions come from the same commit.

### LMS

| Repository | Licence | UI technology | Vietnamese |
| --- | --- | --- | --- |
| [moodle/moodle](https://github.com/moodle/moodle/blob/a8cfae9d7aa3eab9c4771e5f667eef0f60c92b2c/COPYING.txt) | GPL-3.0 or later ([header](https://github.com/moodle/moodle/blob/a8cfae9d7aa3eab9c4771e5f667eef0f60c92b2c/public/theme/boost/lib.php)) | PHP with Mustache templates and SCSS; [React is now a documented option](https://moodledev.io/docs/5.3/guides/javascript/react) | 50% of strings for 5.1 ([language packs](https://download.moodle.org/langpack/5.1/)) |
| [moodlehq/moodleapp](https://github.com/moodlehq/moodleapp/blob/823e6762a032bda1c11e38f375fcad2aee55f9c0/COPYING.txt) | **Apache-2.0** | Angular 20, Ionic 8, Cordova ([package.json](https://github.com/moodlehq/moodleapp/blob/823e6762a032bda1c11e38f375fcad2aee55f9c0/package.json)) | Listed language ([config](https://github.com/moodlehq/moodleapp/blob/823e6762a032bda1c11e38f375fcad2aee55f9c0/moodle.config.json)); completeness unknown |
| [moodlehq/design-system](https://github.com/moodlehq/design-system/blob/3bb5e67d2d3a145bbe3068af89840a226ff7a34c/LICENSE) | GPL-3.0-only ([package.json](https://github.com/moodlehq/design-system/blob/3bb5e67d2d3a145bbe3068af89840a226ff7a34c/package.json)) | React 19, Bootstrap 5, TypeScript | Not applicable |
| [instructure/canvas-lms](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/COPYRIGHT) | AGPL, version 3 only | Rails with React 18 and Instructure UI ([package.json](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/package.json)) | Yes ([vi.yml](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/config/locales/vi.yml)); completeness not measured |
| [instructure/instructure-ui](https://github.com/instructure/instructure-ui/blob/e26cea0999433bbfca51d76f1a8f0f9cf4cef6fd/LICENSE.md) | **MIT** | React, TypeScript | Not applicable |
| [instructure/canvas-android](https://github.com/instructure/canvas-android/blob/896f61ff6fe77937bfad46a53374514a8f9e1b10/README.md) | Apps GPL-3.0, modules Apache-2.0 | Kotlin | Yes, for some apps and modules |
| [instructure/canvas-ios](https://github.com/instructure/canvas-ios/blob/195fb97b2138b4832ba6922dcb909af9466d0fcb/.github/LICENSE) | AGPL-3.0 (file is under `.github`) | Swift | Yes ([vi.lproj](https://github.com/instructure/canvas-ios/tree/195fb97b2138b4832ba6922dcb909af9466d0fcb/Student/Settings.bundle/vi.lproj)); completeness not measured |
| [openedx/openedx-platform](https://github.com/openedx/openedx-platform/blob/9e7f2037aa6f9b41837bb58454ec30d045795278/LICENSE) (was edx-platform) | AGPL-3.0 | Django; learner pages are moving to React apps | See translations below |
| [openedx/frontend-app-learning](https://github.com/openedx/frontend-app-learning/blob/48d2d200076edfa6f4c0a7641c94d10e6fd08431/LICENSE), [learner-dashboard](https://github.com/openedx/frontend-app-learner-dashboard/blob/325aa5e4ed625abeace9ea96ffe975c23ff15018/LICENSE), [authoring](https://github.com/openedx/frontend-app-authoring/blob/a68bf65a53d2e93086303f57d37137b3f4594206/LICENSE), [gradebook](https://github.com/openedx/frontend-app-gradebook/blob/64e749beda8aab2a47b840d55f7b0e227b5914d1/LICENSE), [frontend-base](https://github.com/openedx/frontend-base/blob/cb5acbd13bfb7c0cb3a87d989add95a43097bda5/LICENSE) | AGPL-3.0 | React 18, Paragon 23 ([package.json](https://github.com/openedx/frontend-app-learning/blob/48d2d200076edfa6f4c0a7641c94d10e6fd08431/package.json)) | Learning app: 494 of 511 strings have an entry, 481 differ from English ([vi.json](https://github.com/openedx/openedx-translations/blob/f14f8127c795c37474ba0653d6e04c27e4d4e736/translations/frontend-app-learning/src/i18n/messages/vi.json)) |
| [openedx/paragon](https://github.com/openedx/paragon/blob/0ef627fabbeb0b1258125e3913f380564f3b339b/LICENSE) | **Apache-2.0** | React 18, Bootstrap 4.6, design tokens ([package.json](https://github.com/openedx/paragon/blob/0ef627fabbeb0b1258125e3913f380564f3b339b/package.json)) | In the translations repository |
| [openedx/openedx-translations](https://github.com/openedx/openedx-translations/blob/f14f8127c795c37474ba0653d6e04c27e4d4e736/LICENSE) | CC BY-SA 4.0 | Translation files | See above |
| [sakaiproject/sakai](https://github.com/sakaiproject/sakai/blob/0b6b80aa486ec0b437b67546cfb5e4ce6d83046e/LICENSE) | **ECL-2.0** | Java with JSP, Velocity and HTML templates, plus a set of [web components](https://github.com/sakaiproject/sakai/tree/0b6b80aa486ec0b437b67546cfb5e4ce6d83046e/webcomponents/tool/src/main/frontend/packages) | No platform translation found |
| [ILIAS-eLearning/ILIAS](https://github.com/ILIAS-eLearning/ILIAS/blob/5e36b5c876714285aa63eb666a76e4fd2fc2ca09/LICENSE) | GPL-3.0 | PHP with its own server-side [UI component library](https://github.com/ILIAS-eLearning/ILIAS/tree/5e36b5c876714285aa63eb666a76e4fd2fc2ca09/components/ILIAS/UI/src/Component) | Partial ([ilias_vi.lang](https://github.com/ILIAS-eLearning/ILIAS/blob/5e36b5c876714285aa63eb666a76e4fd2fc2ca09/lang/ilias_vi.lang): about 11,700 lines against 15,600 in English) |
| [chamilo/chamilo-lms](https://github.com/chamilo/chamilo-lms/blob/74c66f662bcdd05f71ce557457b9b98ea58b8c4a/license.txt) | GPL-3.0 or later | Vue 3, PrimeVue 4, Tailwind 3, with some Twig and older PHP pages ([package.json](https://github.com/chamilo/chamilo-lms/blob/74c66f662bcdd05f71ce557457b9b98ea58b8c4a/package.json)) | 8,842 of 8,843 entries filled ([messages.vi_VN.po](https://github.com/chamilo/chamilo-lms/blob/74c66f662bcdd05f71ce557457b9b98ea58b8c4a/translations/messages.vi_VN.po)); quality unknown |
| [OpenOLAT/OpenOLAT](https://github.com/OpenOLAT/OpenOLAT/blob/ee6268f88ac6114e32225e4c13414a788e1e4f1b/NOTICE.TXT) | **Apache-2.0** | Java, server-rendered HTML templates, Bootstrap SCSS | No platform translation found |
| [ls1intum/Artemis](https://github.com/ls1intum/Artemis/blob/06ab36e26e7fdb096153688a72824d0d091ab9f3/LICENSE) (TU Munich) | **MIT** | Angular 22, Tailwind 4 ([versions](https://github.com/ls1intum/Artemis/blob/06ab36e26e7fdb096153688a72824d0d091ab9f3/pnpm-workspace.yaml)) | None; [German and English only](https://github.com/ls1intum/Artemis/tree/06ab36e26e7fdb096153688a72824d0d091ab9f3/src/main/webapp/i18n) |
| [frappe/lms](https://github.com/frappe/lms/blob/bc189ec5e1cda934d47a07fc926c8300955913e4/license.txt) | AGPL-3.0 | Vue 3, [frappe-ui](https://github.com/frappe/frappe-ui/blob/f526afd15595559da7d93d15e82ee683227b7367/license.md) (**MIT**) | 668 of 4,708 entries filled ([vi.po](https://github.com/frappe/lms/blob/bc189ec5e1cda934d47a07fc926c8300955913e4/lms/locale/vi.po)) |

Stud.IP is GPL-2.0 ([COPYING](https://gitlab.studip.de/studip/studip/-/raw/main/COPYING)); whether "or later" applies was not checked. LearnHouse, ClassroomIO and CourseLit are AGPL-3.0 but were not assessed further; they looked aimed at course publishing rather than university administration (**inferred**).

### SIS and timetabling

| Repository | Licence | UI technology | Fit |
| --- | --- | --- | --- |
| [OS4ED/openSIS-Classic](https://github.com/OS4ED/openSIS-Classic/blob/277bb26ebb7ed83050ee4bf2b03950d885d31a71/docs/License.txt) | GPL-2.0 only ([header](https://github.com/OS4ED/openSIS-Classic/blob/277bb26ebb7ed83050ee4bf2b03950d885d31a71/index.php)) | PHP pages | Licence-incompatible with a (A)GPL-3.0 project |
| [francoisjacquet/rosariosis](https://github.com/francoisjacquet/rosariosis/blob/41f001ff7f2c67f039c76e20ff600bd9dadc4ce4/COPYRIGHT) | GPL-2.0 or later | PHP pages | Usable under GPL-3.0; old page model |
| [GibbonEdu/core](https://github.com/GibbonEdu/core/blob/1532966f7c4e1907283dfc2f2a7fc4c935db1eb6/LICENSE) | GPL-3.0 or later ([header](https://github.com/GibbonEdu/core/blob/1532966f7c4e1907283dfc2f2a7fc4c935db1eb6/index.php)) | PHP, Twig | School-oriented |
| [frappe/education](https://github.com/frappe/education/blob/ea7270bd02d68fca8329cb5afe609747dc942edb/license.txt) | GPL-3.0 | Vue 3 student portal: [schedule, grades, fees, attendance, leave](https://github.com/frappe/education/tree/ea7270bd02d68fca8329cb5afe609747dc942edb/frontend/src/pages) | Small, but the closest portal reference |
| [openeducat/openeducat_erp](https://github.com/openeducat/openeducat_erp/blob/5fb0c4cc94f9d567d5b9516b550aad2568760bc1/LICENSE) | LGPL-3.0 | Odoo modules | Tied to Odoo; has Vietnamese files |
| [academico-sis/academico](https://github.com/academico-sis/academico/blob/421316f24fe950e18415b89757a52c50cec6d123/LICENSE) | **MIT** | Laravel 13, Filament 5 ([composer.json](https://github.com/academico-sis/academico/blob/421316f24fe950e18415b89757a52c50cec6d123/composer.json)) | Permissive, but a PHP admin panel |
| [UniTime/unitime](https://github.com/UniTime/unitime/blob/4f33c464deedcf0046c6df90035a346a1b5b6be3/LICENSE) | **Apache-2.0** | Java web application | Timetabling engine candidate, not a UI source |

The "Fit" column is **inferred** from the code layout. None of these systems was installed or run.

## Which interfaces could be adapted

| Source | What exists (**confirmed** from the source tree) | Assessment (**inferred**) |
| --- | --- | --- |
| Open edX learner apps | [Course outline, dates, progress, live and discussion tabs](https://github.com/openedx/frontend-app-learning/tree/48d2d200076edfa6f4c0a7641c94d10e6fd08431/src/course-home); [course cards, filters, dashboard](https://github.com/openedx/frontend-app-learner-dashboard/tree/325aa5e4ed625abeace9ea96ffe975c23ff15018/src/containers); [grades view, filters, bulk history](https://github.com/openedx/frontend-app-gradebook/tree/64e749beda8aab2a47b840d55f7b0e227b5914d1/src) | Best web starting point. Screens are separable, but the learning app is now [a library for the Open edX shell](https://github.com/openedx/frontend-app-learning/blob/48d2d200076edfa6f4c0a7641c94d10e6fd08431/README.rst), so its data layer and shell must be replaced. |
| Paragon | [About 60 components](https://github.com/openedx/paragon/tree/0ef627fabbeb0b1258125e3913f380564f3b339b/src), including data table, stepper, modal and form | Good base. Bootstrap 4 and react-bootstrap 1 are old, so plan for upkeep. |
| Moodle App | [Courses, grades, calendar, messages, notifications](https://github.com/moodlehq/moodleapp/tree/823e6762a032bda1c11e38f375fcad2aee55f9c0/src/core/features) and [assignment, quiz, forum and other activities](https://github.com/moodlehq/moodleapp/tree/823e6762a032bda1c11e38f375fcad2aee55f9c0/src/addons/mod) | Best mobile reference. Angular and Ionic code cannot be dropped into a React app; adapting means porting. |
| Instructure UI | [Component library](https://github.com/instructure/instructure-ui/blob/e26cea0999433bbfca51d76f1a8f0f9cf4cef6fd/README.md) used throughout Canvas | Strong permissive option. Use our own theme, not the Canvas one. |
| Canvas | [Over 200 feature folders](https://github.com/instructure/canvas-lms/tree/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/ui/features): assignments, modules, calendar, gradebook, admin | Broadest coverage, closely tied to Canvas APIs, and stalled in public. Use for study first. |
| Chamilo 2 | [Vue views](https://github.com/chamilo/chamilo-lms/tree/74c66f662bcdd05f71ce557457b9b98ea58b8c4a/assets/vue/views) for courses, assignments, attendance, gradebook, forum and admin | Best choice if the team picks Vue. No WCAG statement found. |
| Sakai web components | [Dashboard, grader, rubrics, conversations, calendar, tasks](https://github.com/sakaiproject/sakai/tree/0b6b80aa486ec0b437b67546cfb5e4ce6d83046e/webcomponents/tool/src/main/frontend/packages) | Framework-neutral and permissive; useful for the grader and rubrics. |
| ILIAS, OpenOlat, Moodle LMS pages | Server-rendered templates | Useful for workflow ideas; expensive to extract. |

## Accessibility and mobile evidence

- **Moodle LMS: confirmed.** Moodle reports WCAG 2.2 AA accreditation, most recently on 30 September 2026. The **Moodle App** was accredited to WCAG 2.2 AA on 7 April 2025 ([Moodle policy page](https://moodledev.io/general/development/policies/accessibility)). Moodle states this itself; the audit reports were not read.
- **Canvas: confirmed for a sample.** WebAIM evaluated a sample and found WCAG 2.2 A and AA conformance, and says it cannot vouch for content changed after 26 June 2025 ([WebAIM](https://webaim.org/services/certification/canvas)).
- **Instructure UI: confirmed claim at 2.1, not 2.2.** Its documentation claims WCAG 2.1 AA contrast for the default theme and 2.1 AAA for the high-contrast theme ([docs](https://github.com/instructure/instructure-ui/blob/e26cea0999433bbfca51d76f1a8f0f9cf4cef6fd/docs/getting-started/accessibility.md)).
- **Open edX: a contribution target, not a certificate.** New features are expected to meet WCAG 2.2 AA ([developer docs](https://docs.openedx.org/en/ulmo/developers/concepts/accessibility.html)). Paragon decided to add runtime axe checks ([decision 0017](https://github.com/openedx/paragon/blob/0ef627fabbeb0b1258125e3913f380564f3b339b/docs/decisions/0017-runtime-a11y-validation.rst)). No conformance report was found.
- **OpenOlat** aims at WCAG 2.1 AA ([manual](https://docs.openolat.org/manual_user/basic_concepts/Accessibility_Principals/)).
- **Chamilo, Sakai, ILIAS, Artemis, Frappe and the SIS products: unknown.** No WCAG 2.2 AA statement was confirmed.
- **Small-screen quality of every web candidate: unknown.** No interface was run or measured on a phone.

## Obligations for our licence

| If we copy from | Our licence can be | What we must do |
| --- | --- | --- |
| MIT (Instructure UI, frappe-ui, Artemis) | Any | Keep the copyright and permission notice ([example](https://github.com/instructure/instructure-ui/blob/e26cea0999433bbfca51d76f1a8f0f9cf4cef6fd/LICENSE.md)). |
| Apache-2.0 (Moodle App, Paragon, OpenOlat, UniTime) | Any except GPL-2.0-only | Keep the licence and notices, mark changed files, carry over any NOTICE text ([licence, section 4](https://github.com/openedx/paragon/blob/0ef627fabbeb0b1258125e3913f380564f3b339b/LICENSE)). GPL-3.0 projects can take Apache code, not the reverse ([ASF](https://www.apache.org/licenses/GPL-compatibility.html)). |
| ECL-2.0 (Sakai) | Any except GPL-2.0-only | As Apache-2.0, with a narrower patent grant; compatible with GPL-3.0 ([FSF list](https://www.gnu.org/licenses/license-list.html)). |
| GPL-3.0 (Moodle LMS and design system, Chamilo, ILIAS, Gibbon, Frappe Education) | GPL-3.0; or AGPL-3.0 for our own parts, combined under section 13 | License the combined work under these terms, mark modifications and dates, keep legal notices in the UI, provide source with any copy distributed ([sections 4-6 and 13](https://github.com/moodle/moodle/blob/a8cfae9d7aa3eab9c4771e5f667eef0f60c92b2c/COPYING.txt)). |
| AGPL-3.0 (Canvas, Open edX apps, Frappe LMS) | **AGPL-3.0** for the combined work | As GPL-3.0, and offer the source of the modified version to everyone who uses it over a network ([section 13](https://github.com/instructure/canvas-lms/blob/1c9f0bb8013ed69c4f2efe11fd483025469b7e6c/LICENSE)). |
| GPL-2.0 only (openSIS Classic) | GPL-2.0 only | Do not copy: GPL-2.0 alone is not compatible with GPL-3.0, and AGPL-3.0 is not compatible with GPL-2.0 ([FSF list](https://www.gnu.org/licenses/license-list.html)). |
| CC BY-SA 4.0 (Open edX translations) | See note | Credit the source and share alike. Creative Commons allows one-way relicensing to GPL-3.0 ([CC](https://creativecommons.org/share-your-work/licensing-considerations/compatible-licenses/)). Use inside an AGPL project needs a legal check; writing our own strings avoids the question. |

Practical consequences (**inferred**):

- **Every university running a modified AGPL version must offer its source to its users.** A "Source code" link in the footer, pointing to the exact deployed version, is the simple way to comply. Secrets and data are not source code.
- **Copying is hard to undo.** Once outside (A)GPL code is included, the project cannot move to a permissive licence or sell exceptions without removing that code or getting its authors' permission. Canvas can dual-license only because it [collects contributor agreements](https://github.com/instructure/canvas-lms/wiki/FAQ).
- **Version wording matters.** Canvas grants version 3 only. Our own files may say "or later", but a combination containing Canvas code stays on version 3.
- **A separate backend may be able to carry another licence,** since the frontend only calls its API. Where the boundary of a combined work falls is a legal question; one licence for the whole repository is simpler.
- **Record provenance.** Keep a third-party notices file listing source repository, commit, licence and changed files for everything copied. Fonts, icons and editors inside these repositories have their own licences and need the same check.

### Names and logos

Code licences do not grant trademark rights. Moodle says so directly ([Moodle support](https://support.moodle.com/support/solutions/articles/80001075428-about-the-moodle-trademark)). Open edX generally requires permission to use its marks, with limited exceptions such as describing compatibility ([policy](https://openedx.org/trademark-licensing-details/)). Remove names, logos and brand themes from anything cloned. Canvas's trademark terms were not read.

### Looking without copying

Studying a product and writing new code for a similar workflow avoids the source licence (**inferred**). How far Vietnamese law protects screen layout and visual design is **unknown** and needs a lawyer.

## Canvas public source status

- **Confirmed:** the newest commit on public `master` is dated 2026-04-30 ([commits](https://github.com/instructure/canvas-lms/commits/master)), and the newest stable branch is `stable/2026-05-20` ([branches](https://github.com/instructure/canvas-lms/branches/all?query=stable%2F2026)).
- **Confirmed:** Instructure published [deploy notes for 2026-06-03](https://community.instructure.com/en/discussion/666160/canvas-deploy-notes-2026-06-03).
- **Confirmed:** Instructure UI is still active, with a commit on 2026-12-26 ([commits](https://github.com/instructure/instructure-ui/commits/master)).
- **Unknown:** why publishing stopped and whether it will resume. Instructure had a security incident in spring 2026 ([update page](https://www.instructure.com/incident_update)), but that page does not mention the repository. No link between the two was found.
- **Inferred:** a Canvas fork would miss later security fixes unless we write them.

## Shortlist

| Rank | Option | Licence consequence | Main cost |
| --- | --- | --- | --- |
| 1 | **Open edX learner apps with Paragon**, Moodle App as mobile reference | Project must be AGPL-3.0 | Replace the Open edX shell and data layer; older Bootstrap base; own accessibility audit |
| 2 | **Paragon or Instructure UI, with screens adapted from the Moodle App** | Free choice, including Apache-2.0 or AGPL-3.0 | More screens to build; Angular screens must be ported |
| 3 | **Chamilo 2 Vue interface** | GPL-3.0, or AGPL-3.0 with Chamilo parts staying GPL-3.0 | Commits the project to Vue; no WCAG evidence |
| 4 | **Canvas screens with Instructure UI** | Project must be AGPL-3.0, version 3 | Public source looks stalled; tightly coupled code |

Option 1 and option 2 share the same start: choose the design system and build the shell. Choosing AGPL-3.0 keeps all four options open; choosing a permissive licence leaves only option 2. Before committing, build one course page and one timetable page in option 1, then test both on a phone, in Vietnamese and with a screen reader.

Rankings are **inferred** and assume a React and TypeScript web frontend. The repository already uses TypeScript, but no frontend framework has been decided.

## Open questions

For the university:

1. Will HCMIU accept AGPL-3.0, including offering its modified source code to users?
2. Who will own the copyright in work by students, staff and contractors, and can they license it to the project?
3. Is there a policy from HCMIU or VNU-HCM on open-source licences or on publishing source code?
4. Which accessibility standard applies, and is an external audit or conformance report required?
5. Which brand rules, logo permissions and Vietnamese terminology must the interface follow?

For the project owner:

1. Is it acceptable that commercial hosts must also share their modifications? If not, AGPL-3.0 is the wrong choice and option 2 applies.
2. React or Vue? This decides between options 1 and 3.
3. Should contributors sign an agreement or a sign-off (DCO)?

For a lawyer: AGPL scope across a separate frontend and backend, use of CC BY-SA translations in an AGPL project, and protection of screen design in Vietnam.

## Limits of this survey

- Repository licence files and sample source headers were read; not every bundled asset or dependency was audited.
- The GNU FAQ, the Moodle trademark policy and the Moodle conformance reports could not be opened. Licence texts, the FSF licence list and other Moodle pages were used instead.
- Translation counts show filled entries, not quality.
