# Blackboard Original course view lifecycle and HCMIU

Research for [issue #26](https://github.com/the-aris-club/hcmiu-stacks/issues/26). Sources read 2027-01-02. Labels: **confirmed** (the cited source says it), **inferred** (our reading of confirmed facts), **unknown**.

## Answer

1. **The dates are real.** The vendor makes every Original course read-only on 2027-01-01, locks the remaining editable areas on 2027-01-07, and converts what is left to Ultra on 2028-01-01. (confirmed, [administrator FAQ][faq])
2. **They very probably do not reach HCMIU's installation as it stands.** The change ships in the current "Blackboard LMS" line, whose January 2027 release is 4001.9. HCMIU reports `3900.13.0-rel.31+9040981`, which is the build of the **Learn 9.1 (self-hosted and managed-hosted)** release of May 2021, not the SaaS build of 3900.13. A 2021 build that is not upgraded should not receive a change released in 2026-27. (inferred; no vendor page found states that self-hosted systems are exempt or included)
3. **HCMIU's nearer problem is an old, unsupported release.** The vendor listed 3900.13 as no longer supported from 2023-07-01. Only the most recent self-hosted release moved to Extended Support at the end of 2023. (confirmed)
4. **The export plan need not race 2027-01-07, but should not wait.** Archive courses on the installation as it is. Do not upgrade it or move it to SaaS before a complete, tested set of archives exists, because Original courses restored into the current product arrive permanently read-only.
5. **One question decides this:** ask the Center of Information Services (CIS) for the deployment type and whether an upgrade or SaaS move is planned. If the answer is SaaS, the vendor dates apply in full.

## Evidence

### Vendor dates

| Date | What happens | Label |
| --- | --- | --- |
| 2026-12-31 | Last day to create, edit, convert in the course, or reopen Original courses | confirmed, [FAQ][faq] |
| 2027-01-01 | All Original courses and organizations are marked Complete and read-only, in test, stage and production alike. The status cannot be removed. No new Original courses | confirmed, [FAQ][faq], [4001.9 notes][jan] |
| 2027-01-07 | A production release locks the remaining areas (menus, tools, Grade Center, groups, import, in-course enrolment) and blocks REST changes. Enrolment through the administrator panel and SIS continues | confirmed, [FAQ][faq], [4001.9 notes][jan] |
| During 2027 | Viewing, reports, export, archive, and copying out into Ultra still work. Administrators can still convert | confirmed, [FAQ][faq] |
| 2028-01-01 | Remaining Original courses are archived by the vendor, then converted to Ultra. Retention of those archives is not settled and is not indefinite | confirmed, [FAQ][faq] |

The [instructor FAQ][ifaq], the ticket's starting point, gives the same dates.

### Which deployments the dates cover

- The FAQ and the release notes say "Blackboard LMS" and "all environments". Neither names SaaS, managed hosting or self-hosting, nor a minimum version. (confirmed absence, [FAQ][faq], [notes][jan])
- The vendor keeps a separate [self-hosting help site][sh]. The pages we read there (home, release notes, schedule, FAQ, course management, migration) contain no Original end-of-life notice. This was not a full crawl. (confirmed for those pages)
- When it announced the end of managed hosting, the vendor said the hosting support timelines were not connected to the Original course view. That predates the current retirement plan. (confirmed, [article 75975][mh])

| Deployment | Vendor status | Do the Original dates apply? |
| --- | --- | --- |
| SaaS | Fully supported, updated continuously ([support guide][guide]) | Yes (inferred from the release notes) |
| Managed hosting | Not supported after 2022-12-31; remaining clients were to move to SaaS ([article 75975][mh]) | Yes, if the client was moved to SaaS (inferred) |
| Self-hosted | Full Support ended 2023-12-31; only the most recent release went to Extended Support ([support guide][guide]) | Not on an un-upgraded old build (inferred); effect of a later upgrade unknown |

### What 3900.13 is

- In the vendor's numbering, 3900 is the Q4 2020 major version and the second number is the minor release. The scheme is shared by all deployments, so **"3900.13" alone does not identify the deployment**. (confirmed, [hosted release schedule][sched])
- The build suffix does help:

| Line | 3900.13 build | Source |
| --- | --- | --- |
| Learn SaaS, production 2021-05-06 | `3900.13.0-rel.24+cf04977` | confirmed, [article 75523][saas13] |
| Learn 9.1, self/managed hosting, May 2021 | `3900.13.0-rel.31+9040981` | confirmed, [self-hosting release notes][shrn], [support guide][guide] |
| HCMIU, observed response header | `3900.13.0-rel.31+9040981` | observed, [blackboard.md](blackboard.md) |

- HCMIU therefore matches the hosted 9.1 package exactly. Since managed hosting was withdrawn, self-hosting is the likeliest explanation. (inferred) A later SaaS patch could in theory have used the same build, and a reported header is not proof of what is installed.
- SaaS reached 3900.121 in July 2025 and 4001.x in autumn 2026 ([release list in the FAQ navigation][faq]). A SaaS site still on a May 2021 build would be very unusual. (inferred)
- The support guide dates 3900.13 as May 2021, no longer supported from 2023-07-01. (confirmed, [support guide][guide])
- The newest hosted release we found is 3900.86.0. (confirmed as listed, [self-hosting release notes][shrn]; whether newer ones exist is unknown) The 3900.84 article lists 3900.13, with HCMIU's exact build, as a valid direct upgrade source. (confirmed, [article 78388][a84])

### Security note

The vendor took Blackboard LMS offline on 2026-12-26 over unauthorized access, and its status page names regional **SaaS** components. (confirmed, [status page][status]) Whether the flaws also exist in 3900.13 is unknown. An unsupported 2021 build should not be assumed patched. (inferred)

## Consequences for export and import

**Export from HCMIU**

- Use **archive**, not export, for records. Archives hold content plus user interactions; exports hold content only. (confirmed, [self-hosting guide][sharch])
- Include copies of course files, not just links. Link-only packages break when the source course goes away. (confirmed, [FAQ][faq])
- Current vendor documentation says archives omit SafeAssign originality reports, inline grading annotations and video feedback recordings, and that Grade Center history is optional. (confirmed for the current product, [archive guide][arch]; 3900.13 may differ) Capture these separately if HCMIU needs them.
- Treat archives as sensitive: they contain student work and grades, and the vendor documents a privilege for archives that include user passwords. (confirmed, [bulk download guide][bulk]) Never place them in this public repository.
- The new REST bulk download arrived in the December 2026 release. (confirmed, [FAQ][faq]) Do not expect it on 3900.13. (inferred) Self-hosting may instead allow database and file-system export, which the vendor describes for full migrations. (confirmed, [migration methods][mig])
- Current documentation deletes user-created packages after 30 days. (confirmed for the current product, [archive guide][arch]; unknown for 3900.13) Copy packages out promptly.

**Import into the new platform**

- Target the Original archive format from 3900.13 and test with a real, authorised sample. Packages follow IMS Content Packaging with Blackboard extensions ([archive guide][arch]), so a generic importer will miss data. (inferred)
- Common Cartridge is a fallback for content only. It drops discussion threads, surveys, grading and several test features. (confirmed, [Common Cartridge guide][cc])
- Do not make Ultra conversion a step in the plan. It is not needed to leave Blackboard, and the vendor says not everything can be preserved. (recommendation; limitation confirmed, [FAQ][faq])

**If HCMIU considers moving to current Blackboard instead**

- An Original course restored there arrives Complete and read-only, and cannot be reopened. (confirmed, [FAQ][faq]) It would have to be taught in Ultra.
- Packages go from older to newer versions only; the vendor guarantees forward compatibility for at least six years. (confirmed, [restore guide][restore]) Counted from May 2021, that minimum ends around May 2027. (inferred; the vendor does not say how it counts)
- Full-system migration requires a supported release first; course-based migration is the alternative. (confirmed, [migration preparation][prep])

**Effect on our own code**

- Our REST notes use a 3900.121.0 API description, far newer than the observed server. Endpoints in it may not exist at HCMIU. (inferred) Check each against the real version before relying on it.

## What would change this answer

- CIS says the service is SaaS, or that a vendor migration is scheduled: all three dates apply, and existing Original courses may already be read-only.
- The header is stale or altered: the version argument falls.
- The vendor confirms that hosted builds contain a date-based lock. We found no sign of one.

A quick check needing no probing: ask an instructor whether an Original course can still be edited after 2027-01-01, and again after 2027-01-07.

## Questions for the university

1. Is Blackboard self-hosted, hosted by a partner, or vendor SaaS? Who operates it?
2. What version and build does the administrator panel show? Is an upgrade or SaaS move planned, and when?
3. Is there a current licence or Extended Support contract? When does it end, and what access remains afterwards?
4. Has the vendor or a reseller sent HCMIU any notice about the Original course view?
5. Are any Ultra courses in use, or only Original?
6. How many courses and how much storage exist, and which terms must be kept? What retention rule applies to student work and grades?
7. Are automatic archives or database and file backups running? Has a restore been tested?
8. Are SafeAssign reports, inline annotations or video feedback needed as records?
9. Who can authorise an archive of one test course, without real student data, for importer work?
10. Has CIS reviewed this installation's exposure after the December 2026 incident?

## Limits

- The Learn 9.1 3900.13 support article itself was unavailable (HTTP 503). The build match rests on the two vendor sources cited above.
- The support guide is dated December 2023; later changes to Extended Support are unknown.
- No HCMIU system was contacted for this note.

[faq]: https://help.anthology.com/blackboard/administrator/en/configure-blackboard/original-course-view-end-of-life.html
[ifaq]: https://help.anthology.com/blackboard/instructor/en/original-course-view.html
[jan]: https://help.anthology.com/blackboard/administrator/en/whats-new/january-2027-release-notes--4001-9-.html
[mh]: https://support.anthology.com/apex/downloadArticleasPDF?id=kaEPU0000002fgp2AA
[saas13]: https://support.anthology.com/apex/downloadArticleasPDF?id=kaEPU00000001GD2AY
[a84]: https://support.anthology.com/apex/downloadArticleasPDF?id=kaEPU0000004CLy2AM
[guide]: http://library.blackboard.com/docs/support/Blackboard_Learn_Support_Services_Guide.pdf
[sh]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting.html
[shrn]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Release_Notes.html
[sched]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Release_Notes/Learn_Hosted_Release_Schedule.html
[sharch]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Course_Management/Managing_Courses/Export_Archive_Restore_Courses.html
[cc]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Course_Management/Common_Cartridge_Course_Packages.html
[mig]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Migration_Planning/Migration_Methods.html
[prep]: https://self-hosting.blackboard.com/Learn/Administrator/Hosting/Migration_Planning/Prepare_to_Migrate_to_Blackboard_Learn_SaaS.html
[arch]: https://help.anthology.com/blackboard/administrator/en/courses-and-organizations/create-courses/export,-archive,-and-restore-courses/archive-courses.html
[bulk]: https://help.anthology.com/blackboard/administrator/en/courses-and-organizations/create-courses/export,-archive,-and-restore-courses/bulk-download-automatic-course-archives.html
[restore]: https://help.anthology.com/blackboard/administrator/en/courses-and-organizations/create-courses/export,-archive,-and-restore-courses/restore-courses.html
[status]: https://status.blackboard.com/
