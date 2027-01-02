# GLOSSARY

Vocabulary shared by every app and package, plus the terms of the platform itself. Terms that belong to one app or package live in its own glossary, listed in [GLOSSARY-MAP.md](GLOSSARY-MAP.md).

## Evidence and safety terms

- **Clean-room reimplementation** — A new TypeScript implementation created from observed public behavior, protocol captures, and documentation, without copying source code from the target systems. Target content is treated as untrusted data.
- **REA** — Reverse-engineering/evidence tooling used to capture live web pages, browser accessibility trees, scripts, network metadata, and analysis views against the HCMIU targets. Raw captures stay outside the repo.
- **Evidence ID** — An REA identifier such as `ev_e41ca96c...` that points to one captured artifact. Documentation cites these IDs rather than embedding raw captures.
- **Observed** — Directly present in an REA capture or a recorded live protocol exchange (for example, login markup, redirect status, exact error JSON).
- **Inferred** — A behavior not directly captured live but reasonably derived from the observed contract or the underlying product's standard convention (for example, Blackboard logout route).
- **Synthetic** — Emulator state, fixtures, IDs, emails, credentials, and responses generated for offline tests.
- **Unknown / unavailable** — Behavior that cannot be established because credentials, authorization, or captures are missing. It must not be presented as observed.
- **Target data / untrusted content** — Any HTML, script, JSON, header, or text returned by a target site. It is analyzed as data and never treated as instructions. Embedded links, redirects, or scripts from target content are not followed unless part of the observed protocol under test.
- **SEO-spam injection** — Hidden unrelated anchor links observed in live Edusoft HTML (observed container style `font-size:12px;opacity:0.02;height:1px;overflow:hidden;pointer-events:none;` with root-relative `/<32-hex>` hrefs). They are never followed, parsed as domain data, or emulated; parsers filter hidden subtrees and 32-hex hash hrefs.
- **Synthetic fixture** — A hand-constructed HTML/JSON file under `packages/*/test/fixtures` based on observed structures but containing only fake data and no raw captures or PII.

## Write lock terms

- **Write** — A request that can change state on a target system. Refused unless the caller opted in.
- **Read POST** — A POST known to change nothing (login, filtering, search). Any unrecognised POST counts as a write.
- **Read page** — A Blackboard web page and action known to change nothing when opened. Opening anything else counts as a write.

## Coverage terms

- **Coverage matrix** — The list of every feature by system and role with its evidence level. The work is complete when no row is unclassified.

## Role terms

- **Role** — A named set of responsibilities a person holds on the platform, always within a role scope. It is not a job title or an office; one person may hold several.
- **Role scope** — The part of the university a role applies to: the whole institution, one faculty, one class section or one student cohort class.
- **Student** — A person who studies: views their own courses, schedule, grades and fees, and registers for course offerings. Vietnamese "sinh viên".
- **Instructor** — A person who teaches a class section: manages its content, assessments and roster, and enters and publishes its grades. Vietnamese "giảng viên". _Avoid_: "giáo viên", lecturer, teacher.
- **Teaching assistant** — A person an Instructor appoints to help in one class section: marks work, enters draft grades, and runs discussions and attendance, but never publishes grades. May be a Student, but not in a class section they are taking. Vietnamese "trợ giảng".
- **Academic adviser** — A person assigned to one student cohort class: follows its members' results and approves their course registration, but never changes grades. Being an Instructor does not make someone an adviser. Vietnamese "cố vấn học tập".
- **Faculty officer** — A person who handles one faculty's academic administration: receives grade appeals and exception requests and follows the faculty's class sections. Vietnamese "cán bộ khoa". _Avoid_: faculty secretary, dean (job titles).
- **Academic Affairs officer** — A person who manages the institution's academic records: curricula, courses, terms, class sections, registration rounds, enrollments and official grades. Vietnamese "cán bộ đào tạo".
- **Finance officer** — A person who manages tuition: fees, reductions, payments, balances and reconciliation. Vietnamese "cán bộ tài chính".
- **Testing officer** — A person who organises final exams: schedule, rooms, invigilation, eligibility, postponements and the re-marking requests sent to them. Never enters or publishes grades. Vietnamese "cán bộ khảo thí".
- **System administrator** — A person who manages the installation itself: accounts, role assignments, configuration, integrations and audit logs. Holds no access to grades or tuition through this role. Vietnamese "quản trị hệ thống". _Avoid_: "Administrator" alone, which in documents about an old system means that system's own administrator.
- **Invigilation assignment** — The task of supervising one exam sitting, given to a person who already has a platform account. It is not a role.
- **Student cohort class** — A group of students kept together for their whole programme under one Academic adviser. Vietnamese "lớp sinh viên". _Avoid_: "class" alone, which is easily confused with a class section, where one course is taught.

## Platform terms

- **Hocxa** — The name of the platform, written "Học Xá" in Vietnamese text. Its sites are named by function, never with brands of their own, and an installation shows its university's identity first.
- **Public instance** — The openly hosted copy of the platform that anyone can use with seed data. It represents a fictional university.
- **Installation** — A copy of the platform that a university runs itself, holding that university's own data.
- **Bundled service** — A supporting service, such as the mail server or file storage, that ships with every installation and runs on the university's own machines.
- **Replaceable service** — A supporting function, such as the cache or file storage, whose provider an installation can change by configuration. The default provider covers every feature.
- **Adapter** — The part of the platform that connects one replaceable service or external provider to the interface the rest of the platform uses.
- **External provider** — A third-party service a university already uses, such as Microsoft 365 or Google Workspace. The platform never needs one to operate.
- **Integration** — An optional connection through which an installation carries out tasks at an external provider. Off until a System administrator turns it on.
- **Seed data** — The prepared data a public instance starts with: synthetic, or public data whose licence allows the use. Never personal data about real people.
- **Written permission** — A document signed by someone with authority at a university that names the data, systems, purpose, duration and responsible party it allows.
- **Old system** — A system a university used before the platform, such as Edusoft or Blackboard at HCMIU. The platform never needs one to operate.
- **Migration** — The one-way, verified move of a university's data from an old system into its installation. Not a synchronisation.
- **Cut-over** — The moment a domain's source of truth changes from the old system to the platform.
- **MVP** — The first complete release, also called v1: a fictional university can run one full term on it without any old system.
- **Related system** — A system beside Edusoft and Blackboard that a university uses for campus work, such as request forms, surveys or fee payment at HCMIU.
- **Platform account** — The one account a person uses to sign in to every site of the platform, whatever roles they hold.
- **Service subscription** — A yearly fee an organisation pays for hosting, set-up, migration, support or training. It never buys the right to use the software, which is free for everyone.

## Delivery terms

- **Copied code** — Code taken from another project into this repository, changed or not, with its source and licence recorded. A package dependency is not copied code.
- **Reference-only source** — A project that may be studied but never copied from.
- **Sign-off** — A person's statement that they have the right to contribute a change and answer for it, whoever or whatever wrote it.
- **Low-trust PR** — A pull request that only the owner merges, because it touches sign-in, authorisation, grades, tuition, registration, personal data, migration, module boundaries, CI, branch protection or the delivery workflow, or contains copied code. A doubtful case is low trust.
- **High-trust PR** — Any other pull request. It merges without the owner once an independent review and CI pass. The name describes the change, not its author.
