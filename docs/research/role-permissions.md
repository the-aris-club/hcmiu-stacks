# Roles and permissions: how institutions adapt them, and what goes wrong

Research date: 2027-01-02. Planning input only. Vocabulary follows the project's GLOSSARY.md, docs/domain-model.md and ADRs 0010 to 0013.

**Labels.** *Observed*: read in the cited source. *Inferred*: reasoned from observed facts. *Assumed*: a judgement or a default that needs confirming. Sections 5 to 9 are recommendations, so they are inferred or assumed unless they cite something.

## 1. Conclusions first

1. **Ship read-only role templates; let a university copy and adjust them; put a small set of safety rules outside the role system.** Neither fixed roles nor a fully editable permission matrix holds up in the evidence.
2. **A copy must remember its origin.** Products that copy without a link drift, and then need special repair mechanisms after upgrades (Sakai, Open edX).
3. **"Only instructors publish class grades" does not match documented practice at several Vietnamese universities.** In some, an office reconciles and releases exam marks. Keep a hard rule, but change which rule it is (section 7). This needs the owner's decision because it changes GLOSSARY.md.
4. **"A system administrator has no access to grades or tuition" is right but incomplete.** Someone who can assign roles can give themselves one. The rule only holds if granting a sensitive role needs a second person from outside system administration.
5. **The system administrator should not control the audit log.** The current glossary gives that role both role assignments and audit logs; NIST guidance says to separate them.
6. **The nine roles miss work that Vietnamese universities do**: student affairs, leadership approval, inspection, head of department, and the cashier/accountant split.

## 2. What existing products do

### 2.1 Moodle: the most flexible model

| Mechanism | Finding | Source |
| --- | --- | --- |
| Capabilities | About 269 capabilities in the core definition file alone, before plugins. *Observed; my own pattern count, so approximate.* | [access.php, 5.1](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/db/access.php) |
| Four permission values | Inherit, allow, prevent, prohibit. Prohibit cannot be overridden lower down. *Observed.* | [role strings](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lang/en/role.php), [accesslib.php](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/accesslib.php) |
| Prohibit in code | One prohibit found on any of a person's roles ends the check with "no", whatever other roles allow. *Observed.* | [accesslib.php](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/accesslib.php) |
| Contexts | Roles and overrides attach at nested contexts such as system, category, course and module. *Observed.* | [Access API](https://moodledev.io/docs/5.1/apis/subsystems/access) |
| Archetypes | The archetype decides what "reset" restores **and** which new permissions a role receives on upgrade. *Observed.* | [role strings](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lang/en/role.php) |
| Risk flags | Spam, personal data, script injection, configuration, managing trust, data loss. *Observed.* | [Roles hardening](https://moodledev.io/docs/5.1/apis/subsystems/roles) |
| Safe override | Teachers may by default override only capabilities without the higher risks. *Observed.* | [access.php](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/db/access.php), [accesslib.php](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/accesslib.php) |
| Site administrator | Passes essentially every capability check; the code comments say this cannot be overridden. *Observed.* | [accesslib.php](https://raw.githubusercontent.com/moodle/moodle/MOODLE_501_STABLE/public/lib/accesslib.php) |
| Upgrades | A new capability can copy each role's current setting for an older one (`clonepermissionsfrom`). The docs say this may suit sites with heavily customised roles better than archetypes. *Observed.* | [Access API](https://moodledev.io/docs/5.1/apis/subsystems/access) |

**What goes wrong.** A custom role without an archetype, and with no clone source on the new capability, gets nothing on upgrade (*inferred from the upgrade code*). The result depends on role, context, override and prohibit together, which is hard to predict by reading (*inferred*). Moodle therefore needs a "check permissions" screen (*observed in the role strings*).

### 2.2 Canvas: bounded customisation

- A custom role must have a base type from a fixed list. *Observed:* [role.rb](https://raw.githubusercontent.com/instructure/canvas-lms/master/app/models/role.rb).
- Each permission declares which base types have it by default (`true_for`) and which **may ever** have it (`available_to`). If the base type is not in `available_to`, the permission is locked and overrides are not even looked up. *Observed:* [permissions_registry.rb](https://raw.githubusercontent.com/instructure/canvas-lms/master/config/initializers/permissions_registry.rb), [role_override.rb](https://raw.githubusercontent.com/instructure/canvas-lms/master/app/models/role_override.rb).
- A parent account can lock a permission so that sub-accounts cannot change it. *Observed:* [Roles API](https://developerdocs.instructure.com/services/canvas/resources/roles).
- Permissions carry human-readable labels, groups, "what this allows" and "considerations" text. About 160 entries (*approximate count*). *Observed:* [permissions_registry.rb](https://raw.githubusercontent.com/instructure/canvas-lms/master/config/initializers/permissions_registry.rb).

**What goes wrong.** "Act as" is one permission whose own description says holders may view and adjust grades and change account settings. *Observed:* [permissions_registry.rb](https://raw.githubusercontent.com/instructure/canvas-lms/master/config/initializers/permissions_registry.rb). Impersonation therefore bypasses a finer permission design (*inferred*).

**Worth copying:** the per-permission ceiling and the explanatory text, as ideas only. ADR 0011 makes Canvas code a last resort.

### 2.3 Blackboard: what happens at 1,100 privileges

- More than 1,100 individual privileges; the vendor publishes a spreadsheet to explain them. *Observed:* [System roles](https://help.anthology.com/blackboard/administrator/en/user-management/roles-and-privileges/system-roles.html), [Roles and privileges](https://help.anthology.com/blackboard/administrator/en/user-management/roles-and-privileges.html).
- Default roles can be edited, except System Administrator and Guest. Several system roles on one person add up. *Observed:* [System roles](https://help.anthology.com/blackboard/administrator/en/user-management/roles-and-privileges/system-roles.html).
- December 2025 added CSV export and import of a role's privileges. *Observed:* [release notes](https://help.anthology.com/blackboard/administrator/en/whats-new/2025-archived-release-notes/december-2025-release-notes--4000-4-.html).
- **Hidden privileges.** A course role copied from Instructor, TA or Grader keeps full gradebook access even when every privilege is removed on screen. *Observed:* [Course roles](https://help.anthology.com/blackboard/administrator/en/user-management/roles-and-privileges/course-and-organization-roles.html).
- **Two enforcement paths.** Domains limit an administrator's scope on screen but do not restrict data through REST APIs or Building Blocks. *Observed:* [Domains](https://help.anthology.com/blackboard/administrator/en/tools-management/domains.html).

### 2.4 Open edX: a useful project to watch

- The new authorization package is built on Casbin, used as an embedded library to avoid running another service. *Observed:* [ADR 0004](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0004-technology-selection.rst).
- Scopes are explicit, and permissions do not cascade silently from broad to narrow scopes. Explaining every decision is a stated requirement. *Observed:* [ADR 0002](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0002-authorization-model-foundation.rst).
- Shipped roles stay read-only and are customised by copying. Custom roles use existing permissions only and have a reserved ID prefix; the IDs are never reused. *Observed, but the ADR is a **draft**:* [ADR 0035](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0035-custom-role-persistence.rst).
- A copy "keeps no link to the original". *Observed, draft:* [ADR 0035](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0035-custom-role-persistence.rst). Another ADR warns that a copied definition can drift from the shipped role and make updates harder to adopt. *Observed, draft:* [ADR 0023](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0023-extend-static-roles.rst).
- If a release removes a permission that a custom role uses, deployment stops before writing anything and lists the affected roles. *Observed, draft:* [ADR 0035](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0035-custom-role-persistence.rst).
- Permissions declare dependencies: granting "edit" also grants "view". *Observed, **accepted**:* [ADR 0034](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0034-permission-dependencies-in-authorization-schema.rst).
- The project found that changes to role definitions were not being recorded, and proposes an audit table storing what was added and removed. *Observed, draft:* [ADR 0037](https://raw.githubusercontent.com/openedx/openedx-authz/main/docs/decisions/0037-custom-role-audit-trail.rst).

I did not verify which of these drafts are already implemented.

### 2.5 Sakai: the cost of copying

Each new site copies roles and permissions from a template. Changing the template affects only future sites. A special `!site.helper` realm exists to grant a new permission to all existing sites afterwards. *Observed:* [What are realms](https://sakai.screenstepslive.com/s/sakai_help/a/954812-what-are-realms), [Realm types](https://sakai.screenstepslive.com/s/sakai_help/a/954818-what-do-the-various-realms-in-sakai-do).

### 2.6 Odoo and OpenEduCat

- Group access rights add up. Group rules widen access, but only inside limits set by global rules, which always narrow it. *Observed:* [Odoo security](https://www.odoo.com/documentation/19.0/developer/reference/backend/security.html).
- Record rules are **default-allow**: with access rights granted and no matching rule, access is given. *Observed:* [Odoo security](https://www.odoo.com/documentation/19.0/developer/reference/backend/security.html).
- Odoo warns of the "impotent admin", where nobody can change access rights any more. *Observed:* [Access rights](https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html).
- OpenEduCat core 18.0 defines two main groups. Its back-office manager group implies Odoo's system settings group, so academic administration and system administration are one. *Observed:* [op_security.xml](https://raw.githubusercontent.com/openeducat/openeducat_erp/18.0/openeducat_core/security/op_security.xml).

### 2.7 Banner and PeopleSoft

- PeopleSoft links user profiles to roles and roles to permission lists; row-level permission lists attach directly to the user. *Observed:* [Security basics](https://docs.oracle.com/cd/F82753_01/pt860pbr3/eng/pt/tsec/SecurityBasics-c07658.html).
- PeopleSoft Query security applies only inside Query and does not control page access. *Observed:* [Online security](https://docs.oracle.com/cd/F86650_01/pt859pbr5/eng/pt/tsec/PeopleSoftOnlineSecurity-c0765d.html). This is a second case of two enforcement paths.

## 3. What goes wrong in practice

| Failure | Evidence | Lesson |
| --- | --- | --- |
| Permission follows the screen, not the action | 173 of 197 staff who could change residency status, which affects tuition, did not need to. They needed the same form to edit curriculum data. *Observed:* [Florida Auditor General 2021-212](https://flauditor.gov/pages/pdf_files/2021-212.pdf) | One permission per meaningful action |
| Access is never reviewed | 18 of 150 Banner accounts had unneeded access to student data, two of them student employees who could update records. No comprehensive review had been done. *Observed:* [Florida Auditor General 2020-130](https://flauditor.gov/pages/pdf_files/2020-130.pdf) | Periodic review, expiry dates |
| Vendor roles copied without analysis | Delivered PeopleSoft roles with "correct history", which replaces a row without a trace, were copied at implementation without checking the need. Rated high risk. *Observed:* [UT San Antonio audit 2021-25](https://www.utsystem.edu/sites/default/files/documents/ut-system-reports/2021/utsa-continuous-auditing-peoplesoft-correction-access-and-segregation-of-duties-report/utsa-continuous-auditing-peoplesoft-correction-access-and-segregation-of-duties-report.pdf) | Show risk when copying; offer no traceless edit at all |
| Technical staff can edit grades | In a 2016 case at a Da Nang college, police said a contract network administrator who had been given the grade software password raised grades for 1.5 to 1.7 million VND per course. These were charges, not a verdict. *Observed in press:* [Pháp Luật Việt Nam](https://baophapluat.vn/khoi-to-4-bi-can-nhan-tien-ban-diem-cho-sinh-vien-tai-da-nang-post221239.html) | System administration must not reach grades |
| Copies drift from templates | Sakai, Open edX (section 2) | Keep the link and the differences |
| Permissions hidden from the screen | Blackboard (2.3) | The screen must show everything that is enforced |
| API bypasses scope | Blackboard domains (2.3) | One check for interface, API, exports and jobs |
| Lock-out | Odoo (2.6) | Protect the last administrators |

## 4. General practice

- **NIST role-based access control.** The standard has core, hierarchical, static separation and dynamic separation components. *Observed:* [NIST RBAC FAQ](https://csrc.nist.gov/projects/role-based-access-control/faqs).
- **Separation of duties.** NIST distinguishes static (conflicting roles cannot be held together) from dynamic (enforced at the time of the action, such as a two-person rule). *Observed:* [NIST glossary](https://csrc.nist.gov/glossary/term/separation_of_duty).
- **Audit independence.** People who administer access control should not also administer audit functions. *Observed in a reproduction of NIST SP 800-53:* [AC-5](https://csf.tools/reference/nist-sp-800-53/r5/ac/ac-5/).
- **Dual authorization.** Reduces insider risk; rotating approvers reduces collusion. *Observed, same type of source:* [AC-3(2)](https://csf.tools/reference/nist-sp-800-53/r5/ac/ac-3/ac-3-2/).
- **AWS managed policies.** Customers cannot edit them; AWS updates reach everyone attached. When a change could break customers, AWS makes a new policy and deprecates the old one. *Observed:* [managed policies](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_managed-vs-inline.html), [deprecation](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_managed-deprecated.html).
- **AWS permissions boundaries.** They set a maximum and grant nothing; effective access is the intersection. *Observed:* [boundaries](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html).
- **Cedar.** Default deny, and forbid always overrides permit. The documentation calls forbid policies guardrails that can be understood on their own. *Observed:* [authorization](https://docs.cedarpolicy.com/auth/authorization.html).
- **Zanzibar and OpenFGA.** OpenFGA recommends modelling custom roles as data when users create them at run time. *Observed:* [custom roles](https://openfga.dev/docs/modeling/custom-roles). Zanzibar describes the "new enemy" problem, where old permissions are applied to new content. *Observed:* [paper](https://www.usenix.org/system/files/atc19-pang.pdf).
- **Keycloak.** Supports composite roles but advises against overusing them, and has an evaluation tab showing which permission gave a result. *Observed:* [server administration](https://www.keycloak.org/docs/latest/server_admin/index.html).
- **Simulators.** AWS states that its simulator can differ from the live system. *Observed:* [policy simulator](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_testing-policies.html).
- **Multi-party approval.** Google Workspace can require a second administrator for chosen sensitive settings. *Observed:* [Google](https://support.google.com/a/answer/13790448?hl=en). AWS protects a predefined list of operations and advises against it where the overhead is not justified by the risk. *Observed:* [AWS](https://docs.aws.amazon.com/mpa/latest/userguide/what-is.html).
- **Temporary elevation.** Microsoft offers time-limited, approval-based activation of privileged roles. *Observed:* [PIM](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-configure). It also advises two or more emergency accounts. *Observed:* [emergency access](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access).

## 5. How Vietnamese universities divide the work

**Legal frame.** The 2025 Higher Education Law lists faculties, departments "if any", institutes, centres, offices and other units, and leaves the structure to each institution's own regulation under ministry guidance. *Observed:* [Law 125/2025/QH15, Article 15](https://cdn.haiphong.gov.vn/gov-hpg/1/tintuc/2026/4/luat-giao-duc-dai-hoc-sua-doi-2025639109113548222173.pdf). Circular 08/2021 leaves the organisation of exams, marking and re-marking to each institution's regulation. *Observed in a copy on a college website:* [Article 9(5)](https://spnttw.edu.vn/wp-content/uploads/2021/05/thong-tu-08-1-da-gop.pdf). So no national office layout can be hard-coded (*inferred*).

**Who handles exam marks**

| Institution and document | Enters | Checks | Releases to students |
| --- | --- | --- | --- |
| Hanoi University of Natural Resources and Environment, exam regulation, 2025 | Instructor | Testing and quality office reconciles against the papers | **Testing and quality office** for exam marks; the instructor for coursework and re-marks |
| International School, VNU Hanoi, exam procedure, 2022 | Leadership decides: testing centre with the training office, or the instructor in the software | Testing centre checks anonymisation and transfer | Through the training software; the **training office** is named for oral and practical exams |
| Tân Trào University, decision amending unit duties, 2025 | **Quality and inspection office** compiles and enters | Same office | **Same office** |
| Nha Trang University, decision on unit duties, about 2018 | For part-time programmes, the **training centre** enters and manages marks | Not stated | Not stated |

All *observed*: [HUNRE](https://hunre.edu.vn/download/news/2025/06/16/154304_1.%20Quy%20%C4%91inh%20v%E1%BB%81%20ho%E1%BA%A1t%20%C4%91%E1%BB%99ng%20kh%E1%BA%A3o%20th%C3%AD%20t%E1%BA%A1i%20Tr%C6%B0%E1%BB%9Dng%20%C4%90%E1%BA%A1i%20h%E1%BB%8Dc%20TN&amp;MT%20H%C3%A0%20N%E1%BB%99i_Signed.pdf), [VNU-IS](https://www.is.vnu.edu.vn/wp-content/uploads/2023/06/823.2.Quy-trinh-khao-thi.8.2022.pdf), [Tân Trào](https://daihoctantrao.edu.vn/van-ban/quyet-dinh-sua-doi-bo-sung-mot-so-dieu-quy-dinh-chuc-nang-nhiem-vu-quyen-han-cua-cac-don-vi-trong-truong-dai-hoc-tan-trao-687.html), [Nha Trang](https://phongtchc.ntu.edu.vn/uploads/42/files/van-ban/Quyet%20dinh/Quyet%20dinh%20100-Q%C4%90-%C4%90HNT%20ban%20hanh%20chuc%20nang%20nhiem%20vu%20cua%20cac%20don%20vi.pdf). The VNU-IS file has a blank decision number, and the Nha Trang one may have been replaced since.

**Other differences**

- **Scheduling.** The training office schedules regular-programme exams at HUNRE, and a continuing education centre does so for part-time programmes. *Observed:* [HUNRE](https://hunre.edu.vn/download/news/2025/06/16/154304_1.%20Quy%20%C4%91inh%20v%E1%BB%81%20ho%E1%BA%A1t%20%C4%91%E1%BB%99ng%20kh%E1%BA%A3o%20th%C3%AD%20t%E1%BA%A1i%20Tr%C6%B0%E1%BB%9Dng%20%C4%90%E1%BA%A1i%20h%E1%BB%8Dc%20TN&amp;MT%20H%C3%A0%20N%E1%BB%99i_Signed.pdf). At Nha Trang, a centre runs part-time undergraduate study, including its student files. *Observed:* [Nha Trang](https://phongtchc.ntu.edu.vn/uploads/42/files/van-ban/Quyet%20dinh/Quyet%20dinh%20100-Q%C4%90-%C4%90HNT%20ban%20hanh%20chuc%20nang%20nhiem%20vu%20cua%20cac%20don%20vi.pdf). The mode of study therefore divides responsibility, and the current four scopes cannot express it (*inferred*).
- **IT centre.** At HUNRE, the library and IT centre manages grades in the software, assigns access, and corrects marks after receiving a signed record. *Observed:* [HUNRE](https://hunre.edu.vn/download/news/2025/06/16/154304_1.%20Quy%20%C4%91inh%20v%E1%BB%81%20ho%E1%BA%A1t%20%C4%91%E1%BB%99ng%20kh%E1%BA%A3o%20th%C3%AD%20t%E1%BA%A1i%20Tr%C6%B0%E1%BB%9Dng%20%C4%90%E1%BA%A1i%20h%E1%BB%8Dc%20TN&amp;MT%20H%C3%A0%20N%E1%BB%99i_Signed.pdf). This conflicts directly with the project's administrator rule.
- **Re-marking.** The training office receives requests at VNU-IS and a one-stop office supports them at HUNRE. The head of department at HUNRE, or the faculty head at VNU-IS, settles disagreements. *Observed:* [VNU-IS](https://www.is.vnu.edu.vn/wp-content/uploads/2023/06/823.2.Quy-trinh-khao-thi.8.2022.pdf), [HUNRE](https://hunre.edu.vn/download/news/2025/06/16/154304_1.%20Quy%20%C4%91inh%20v%E1%BB%81%20ho%E1%BA%A1t%20%C4%91%E1%BB%99ng%20kh%E1%BA%A3o%20th%C3%AD%20t%E1%BA%A1i%20Tr%C6%B0%E1%BB%9Dng%20%C4%90%E1%BA%A1i%20h%E1%BB%8Dc%20TN&amp;MT%20H%C3%A0%20N%E1%BB%99i_Signed.pdf).
- **Student affairs.** Keeps student files, scholarships, benefits and conduct assessment at Nha Trang. *Observed:* [Nha Trang](https://phongtchc.ntu.edu.vn/uploads/42/files/van-ban/Quyet%20dinh/Quyet%20dinh%20100-Q%C4%90-%C4%90HNT%20ban%20hanh%20chuc%20nang%20nhiem%20vu%20cua%20cac%20don%20vi.pdf). At the University of Finance and Marketing it is the standing member of the council that considers tuition reductions. *Observed:* [UFM](https://phongcongtacsinhvien.ufm.edu.vn/Resources/Docs/SubDomain/phongcongtacsinhvien/VanBanCTSVMoi/Chucnangnhiemvu_1791-QDBanHanhChucNangNhiemVuCTSV.pdf).
- **Finance.** The planning and finance office handles revenue and also, at Nha Trang, leads the setting of admission quotas. *Observed:* [Nha Trang](https://phongtchc.ntu.edu.vn/uploads/42/files/van-ban/Quyet%20dinh/Quyet%20dinh%20100-Q%C4%90-%C4%90HNT%20ban%20hanh%20chuc%20nang%20nhiem%20vu%20cua%20cac%20don%20vi.pdf).
- **Cashier and accountant.** A Ministry of Finance department, quoted in a lawyers' journal, says Article 52(4) of the Accounting Law bars a cashier from being an accountant in the same accounting unit, with listed exceptions. *Observed second-hand:* [Luật sư Việt Nam](https://lsvn.vn/ke-toan-co-duoc-kiem-nhiem-thu-quy-a180370.html). The project's Finance officer covers payments and reconciliation together, so that role may need splitting (*inferred; ask counsel*).

**Meaning for the design.** Office names are not roles. The same office name covers different work, and the same work sits in different offices. This supports the glossary's choice that a role is not an office.

## 6. Design options

| Option | For | Against | Verdict |
| --- | --- | --- | --- |
| A. Fixed nine roles | Simplest to test and explain | Cannot express section 5; universities would share accounts or over-grant | Reject |
| B. Fixed roles with a few switches | Safe, easy onboarding | Switches multiply; no new roles | Use for workflow choices only |
| **C. Read-only templates, linked copies, fixed guards** | Covers the office differences; upgrades stay manageable | More to build: differences, guards, upgrade review | **Recommend** |
| D. Fully editable, with overrides and denies at every level | Maximum flexibility | Unpredictable results; needs expert administrators | Reject |
| E. Written policies (Cedar, OpenFGA, Casbin) | Expressive, some analysis tools | University staff cannot edit it safely; another language or service | Not as the user-facing model |

**Engine.** Keep roles, permissions and assignments as PostgreSQL tables checked by one module inside the application (*assumed adequate at single-university scale; not measured*). An external service adds something each university must run and back up, which sits badly with ADRs 0010 and 0012. Open edX reached a similar conclusion about extra services. Keycloak can be a sign-in option but should not hold academic permissions (*inferred*).

## 7. Recommended design

### 7.1 Building blocks

- **Permission.** Defined in code, never by a university. One meaningful action, such as "release exam marks". Each has: plain Vietnamese and English text, a group, a risk level, the scopes it allows, the permissions it depends on, and **the role kinds that may ever hold it**.
- **Role template.** Shipped with the platform, read-only, versioned.
- **Institution role.** A linked copy: template, template version, and the permissions added or removed.
- **Assignment.** Person, role, scope, start date, optional end date, reason, who granted it.
- **Guard.** A safety rule in code that can only refuse.
- **Office.** A unit with the university's own name, a suggested set of roles, and members. Joining an office suggests roles; it does not silently grant them.

### 7.2 Decision rule

Access is allowed only when an active assignment grants the permission in a scope covering the record, **and** no guard refuses. Roles add up. Universities get no "deny" setting: to remove access, remove the permission or the assignment. This avoids Moodle's four-value puzzle and keeps the strong refusals in one tested place.

The same check must serve the interface, API, exports, reports, background jobs and plugins. Writes should check permission in the same transaction as the change.

### 7.3 Permission groups

Aim for roughly 60 to 100 permissions in about a dozen groups (*assumed target*): accounts and roles; organisation; curricula; terms and class sections; registration; course sites; assessment and marks; exams; official grades; student files; tuition; requests; audit and settings. Separate view, edit, approve, release and export where the risk differs. Exporting many people's data is its own permission.

### 7.4 Scopes

Keep the four: institution, faculty, class section, student cohort class. Universities choose which unit, not new scope types. Each permission states whether it reaches down, for example from faculty to its class sections.

Two additions to consider, based on section 5:

- **Mode of study**, as an optional filter on institution or faculty scope. Needed early if a pilot runs part-time undergraduate programmes.
- **Department**, for question banks and re-mark decisions. The glossary now says departments are for grouping only.

Campus is plausible, but I found no role evidence for it.

### 7.5 Grade publication: change the hard rule

Replace "only instructors publish" with a rule that protects the same thing:

> No one may release marks they entered for an exam without the check the university has chosen, and nobody changes a published grade alone.

Then offer a **closed list** of release workflows, chosen at onboarding and per type of assessment:

1. **Instructor releases.** The default and the current rule.
2. **Instructor submits, an office checks and releases.** The office can return marks but cannot edit them. Fits HUNRE.
3. **An office transcribes marks from signed mark sheets, a second person checks, then releases.** Fits Tân Trào and one VNU-IS variant.

| | Keep the current rule | Adopt the closed list |
| --- | --- | --- |
| For | Simple, clear responsibility | Matches documented practice |
| Against | Some universities would share instructor accounts or ask for a fork | More states to build and test; glossary and ADR change |

**Recommendation:** adopt the list, build workflows 1 and 2 first, and add 3 when a university needs it. Coursework stays with the instructor.

### 7.6 Upgrades

| Change in a release | Shipped template | Institution's copy |
| --- | --- | --- |
| New low-risk permission | Added and reported | Waits in a review list |
| New high-risk permission | Off until approved | Waits in a review list |
| Existing permission split or renamed | New parts follow the old setting | Same, so nobody loses access |
| Permission removed | Listed before upgrade | Upgrade check stops and names the affected roles |
| Template otherwise changed | New version | Shows a three-way comparison: accept, reject or later |

New features must say "waiting for a permission decision" rather than simply disappear. Plugins declare their own permissions under their own prefix, cannot change guards, and are never added to a role automatically.

### 7.7 Preview

1. **Explain:** why this person can or cannot do this, naming the role, scope and guard.
2. **Person view:** everything a person can do and where, in plain language. Shows permissions, not other people's data.
3. **Change preview:** before saving, who gains or loses what, with high-risk gains first.
4. **Role view:** the interface as a role would see it, with made-up data.

Preview must run the real decision code, given AWS's warning about its simulator. Leave out signing in as another person for v1. If support needs it later: read-only, time-limited, visible to that person, and never for grades or tuition.

### 7.8 Two-person approval

Required for:

- granting or widening a role that holds high-risk permissions: official grades, tuition, role management, audit, bulk export;
- changing the grade release workflow or an approval rule;
- any exception to a conflicting-role rule;
- installing a plugin that requests high-risk permissions.

The requester cannot approve. For grades or tuition, the approver comes from that area rather than system administration. Requests expire. **Removing access takes effect at once**, except for the last administrators. Routine assignments, such as an instructor for a class section, need no approval; otherwise people learn to click through.

**Small universities and lock-out.** Onboarding asks for at least two administrators and one approver from each of academic affairs and finance. Emergency access is a command run on the server that creates a short-lived grant, notifies the approvers and cannot be hidden in the interface.

## 8. What must never be configurable, and what should be

### Never configurable in the product

1. Access is refused unless granted.
2. No person grants a role to themselves, or approves their own request, change or exception.
3. System administration roles cannot contain grade or tuition permissions, and vice versa.
4. A published grade changes only through a grade correction with a reason, a requester and a different approver.
5. Tuition entries are added, never edited or deleted (already ADR 0013).
6. Audit records cannot be edited or deleted through the product. Role changes, exceptions and emergency access are always recorded.
7. A teaching assistant never releases grades, and is never one in a class section they are taking (already in the glossary).
8. Nobody marks, releases or corrects their own grades, or approves their own reduction.
9. Every path uses the same check, and plugins cannot bypass guards.
10. At least two people can always manage roles; one may be reached through emergency access.

**Limit to state openly.** The university controls the server, the database and, under the AGPL, the code. These rules stop misuse through the product, not by someone with database access. Sending audit records to a second system run by other staff would make tampering easier to detect (*inferred*).

### Configurable by each institution

- Role names, copies, and permissions within each ceiling.
- Which office does which work, and office names.
- Grade release workflow, from the closed list.
- Who receives and decides re-marking, postponement and reduction requests.
- Whether advisers must approve registration, and what faculty officers can see.
- Number of approvers **above** the minimum, expiry periods, review frequency.
- Conflicting role pairs: stricter freely; a default pair can be relaxed only with two-person approval, a reason and an end date. Default pairs: cashier with reconciliation; role management with audit; system administration with grades or tuition.

The last pair needs care: rule 3 stops one *role* from mixing them, while a *person* holding both is a time-limited exception. Very small universities may need it.

## 9. Changes this suggests to the nine roles

| Suggestion | Reason | Status |
| --- | --- | --- |
| Add **Student affairs officer** | Student files, benefits, conduct, reductions (section 5) | Recommend |
| Add **Auditor**, read-only | Separate audit from system administration | Recommend |
| Split **Finance officer** into collecting and reconciling templates | Accounting Law, second-hand source | Recommend after legal check |
| Add an **approver** for leadership decisions | Leadership decides corrections and workflow at VNU-IS | Could be a permission instead of a role |
| Add **Head of department** | Settles re-marks at HUNRE | Wait for a pilot university |

**Onboarding.** Ask about work, not permissions: "Who schedules finals? Who checks marks? Who releases them? Who receives re-mark requests? Who assesses fee reductions? Do part-time programmes have their own office?" The answers select templates and a release workflow, then show the person view before anything goes live.

**Suggested order.** For v1: permission catalogue, templates, linked copies, guards, explain and person view, approval for high-risk grants, role-change audit, upgrade review list. Later: change preview for large sites, mode-of-study filter unless a pilot needs it sooner, workflow 3, scheduled access reviews.

## 10. What I could not verify

- **Moodle user documentation** (docs.moodle.org) was behind a captcha, so Moodle claims rest on source code and developer documentation.
- **Accounting Law Article 52** was read only as quoted in a journal. I did not check whether later amendments changed it.
- **Personal data rules.** A search summary said Decree 356/2025 requires access limits for sensitive personal data. I could not open the text, so do not rely on it or assume grades count as sensitive.
- **Circular 08/2021** may have been replaced since the 2025 law. Not checked.
- **Vietnamese evidence** is a handful of institutions whose documents were public. It proves variation, not how common each pattern is. Written rules may also differ from daily practice.
- **The first-case university's** own division of work was not researched here. Ask it the onboarding questions.
- **Counts** for Moodle and Canvas are pattern counts. The 60 to 100 permission target is a judgement.
- **NIST SP 800-53** text was read on a third-party reproduction.
- **Banner** value-based and fine-grained controls were not studied in depth, and no current vendor page was available.

## 11. Decisions needed from the owner

1. Keep "only instructors publish", or adopt the closed list of workflows?
2. Move audit logs from System administrator to a separate Auditor?
3. Add Student affairs officer, and split Finance officer?
4. May one person hold both system administration and a grade or tuition role by time-limited exception?
5. Is mode of study needed as a scope filter for v1?
