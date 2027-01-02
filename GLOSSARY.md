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

- **Role** — A named set of responsibilities and permissions a person holds on the platform, always within a role scope. It is not a job title or an office; one person may hold several. Vietnamese "vai trò".
- **Built-in role** — A role that ships with the platform and recommended permissions. A university may switch it on or off, adjust it or add roles of its own, within the safety rules. Vietnamese "vai trò có sẵn".
- **Safety rule** — A limit on roles and permissions that no installation can switch off, such as nobody approving their own request. Vietnamese "luật an toàn".
- **Role scope** — The part of the university a role applies to: the whole institution, one faculty, one class section or one student cohort class.
- **Student** — A person who studies: views their own courses, schedule, grades and fees, and registers for class sections. Vietnamese "sinh viên".
- **Instructor** — A person who teaches a class section: manages its content, assessments and roster, and enters its grades. Publishes them too, unless the university has an office check and publish them. Vietnamese "giảng viên". _Avoid_: "giáo viên", lecturer, teacher.
- **Teaching assistant** — A person an Instructor appoints to help in one class section: marks work, enters draft grades, and runs discussions and attendance, but never publishes grades. May be a Student, but not in a class section they are taking. Vietnamese "trợ giảng".
- **Academic adviser** — A person assigned to one student cohort class: follows its members' results and approves their course registration, but never changes grades. Being an Instructor does not make someone an adviser. Vietnamese "cố vấn học tập".
- **Faculty officer** — A person who handles one faculty's academic administration: receives grade appeals and exception requests and follows the faculty's class sections. Vietnamese "cán bộ khoa". _Avoid_: faculty secretary, dean (job titles).
- **Academic Affairs officer** — A person who manages the institution's academic records: curricula, courses, terms, class sections, registration rounds, enrollments and official grades. Vietnamese "cán bộ đào tạo".
- **Finance officer** — A person who manages tuition: fees, reductions, payments, balances and reconciliation. Vietnamese "cán bộ tài chính".
- **Testing officer** — A person who organises final exams: schedule, rooms, invigilation, eligibility, postponements and the re-marking requests sent to them. Never enters grades, and publishes them only where the university has chosen this office to check them. Vietnamese "cán bộ khảo thí".
- **System administrator** — A person who manages the installation itself: accounts, role assignments, plugins, integrations, appearance and updates. May read audit logs but never change them, and has no access to grades or tuition. The role cannot be switched off. Vietnamese "quản trị hệ thống". _Avoid_: "Administrator" alone, which in documents about an old system means that system's own administrator.
- **Auditor** — A person who reads audit logs and changes nothing. Off by default. Vietnamese "kiểm toán viên".
- **Student affairs officer** — A person who looks after student matters outside teaching and grades. Off by default. Vietnamese "cán bộ công tác sinh viên".
- **Invigilation assignment** — The task of supervising one exam sitting, given to a person who already has a platform account. It is not a role.
- **Student cohort class** — A group of students kept together for their whole programme under one Academic adviser. Vietnamese "lớp sinh viên". _Avoid_: "class" alone, which is easily confused with a class section, where one course is taught.

## People and identity terms

- **Person** — One human being known to an installation, whether or not they have a platform account. Vietnamese "người".
- **External identifier** — A code that another system or an office gives to a record, such as a student number, staff number or old-system key. The platform stores it but never relies on it to tell records apart. Vietnamese "mã định danh ngoài".

## Academic structure terms

- **Programme** — A course of study leading to a degree, such as Computer Science. It outlives any single version of its content. Vietnamese "chương trình đào tạo". _Avoid_: major, which is not always the same thing.
- **Curriculum** — One version of a programme: its required courses, elective groups and standard plan, applied to named admission cohorts. Once applied it is never overwritten; a change makes a new version. Vietnamese "khung chương trình".
- **Admission cohort** — The students admitted in the same intake year. Vietnamese "khóa tuyển sinh". _Avoid_: "cohort" alone, which is easily confused with a student cohort class.
- **Programme study** — One Student following one programme, with its own admission cohort, curriculum and status. A person who changes programme, studies two, or returns after leaving has more than one. Vietnamese "quá trình học".
- **Course** — A lasting entry in the catalogue, with a code, name and credits, not tied to any term. Vietnamese "học phần". _Avoid_: "môn học", subject.
- **Prerequisite** — A course that must be passed before another is taken. Vietnamese "học phần tiên quyết".
- **Prior course** — A course that must have been taken, though not necessarily passed, before another. Vietnamese "học phần học trước".
- **Corequisite** — A course that must be taken at the same time as another. Vietnamese "học phần song hành".
- **Equivalent course** — A course a curriculum accepts in place of another. Vietnamese "học phần tương đương".
- **Academic rule set** — A dated version of the academic rules, such as the grading scale, pass mark, rounding, credit limits and warning criteria. It applies to a programme study, so Students in one class section may follow different ones. Vietnamese "bộ quy chế".
- **Rule kind** — One type of academic rule the platform understands, such as rounding or retakes, filled in with parameters. Vietnamese "loại quy tắc".
- **Preset** — A ready-made academic rule set offered when an installation is set up. It stays a draft until an Academic Affairs officer issues it. Vietnamese "bộ mẫu".
- **Faculty** — An academic unit that runs programmes and courses; each installation chooses the name it shows, such as "School". Vietnamese "khoa".
- **Department** — An optional unit within a faculty, used only for grouping. Vietnamese "bộ môn".
- **Academic year** — A year of study that contains terms. Vietnamese "năm học".
- **Term** — A main or summer teaching period within one academic year. Registration, exam and payment periods are dates within a term, not terms of their own. Vietnamese "học kỳ". _Avoid_: semester.
- **Course offering** — One course opened in one term. Vietnamese "học phần mở trong kỳ".
- **Class section** — One group of a course offering, with its own Instructors, schedule and capacity. Students register for it and are enrolled in it. Vietnamese "lớp học phần". _Avoid_: "class" or "group" alone.
- **Section part** — A part of a class section, such as a lab group, with its own schedule, teacher, capacity and roster. It has no enrollment, grade or fee of its own; a Student chooses it while registering for the class section. Vietnamese "tổ thực hành".
- **Meeting pattern** — The weekly rule for when and where a class section or section part meets, used to detect clashes. Vietnamese "lịch học".
- **Class meeting** — One dated occurrence of teaching, which may be cancelled, moved or added. Attendance is taken against it. Vietnamese "buổi học".

## Registration and enrollment terms

- **Registration round** — A period within a term when named groups of Students may register, adjust or cancel under its own rules. A term may have several. Vietnamese "đợt đăng ký".
- **Registration** — A Student's request for a place in a class section. It holds the place while it waits for approval, and it may be refused or cancelled. Vietnamese "đăng ký học phần".
- **Enrollment** — A Student's official membership of a class section, created when a registration is accepted or directly by an Academic Affairs officer. Rosters, grades and fees depend on it. Dropping or withdrawing changes its status and never deletes it. Vietnamese "ghi danh".
- **Course attempt** — One occasion on which a Student takes a course, seen through its enrollment and course grade. All attempts are kept. Vietnamese "lần học". _Avoid_: "attempt" alone, which is easily confused with a test attempt.
- **Hold** — A block on named actions, such as registering or sitting exams, with a reason and a person or rule that placed it. Unpaid tuition is one kind. Vietnamese "tạm khóa".
- **Academic warning** — A formal decision about a programme study after a results review. The platform proposes; people decide. Vietnamese "cảnh báo học vụ". _Avoid_: probation.
- **Student request** — A Student's application for a decision, with a type and a status. An approved request never changes records by itself; the area that owns the record makes the change. Vietnamese "đơn của sinh viên".

## Learning terms

- **Course site** — The online space of one class section. Vietnamese "trang lớp học".
- **Material** — A piece of teaching content, such as slides or a link. Vietnamese "học liệu".
- **Placement** — The appearance of one material on one course site. A material may have several; copying a site makes new placements. Vietnamese "vị trí đăng".

## Grade and exam terms

- **Assessment** — A piece of work in a class section that an Instructor sets and that can be marked, such as an assignment, quiz or class test. Vietnamese "bài đánh giá".
- **Assignment** — An assessment answered by handing in work. Vietnamese "bài tập".
- **Submission** — The work one Student hands in for an assignment. Vietnamese "bài nộp".
- **Online test** — An assessment answered question by question on the platform. Vietnamese "bài kiểm tra trực tuyến".
- **Test attempt** — One Student's sitting of an online test, fixed to the question versions shown at the time. Vietnamese "lượt làm bài".
- **Question bank** — The versioned questions belonging to a course, reused across terms and class sections. Vietnamese "ngân hàng câu hỏi".
- **Mark** — The result of one Student on one assessment or exam. Vietnamese "điểm bài".
- **Gradebook item** — One column of a class section's gradebook, such as Quiz 3. Vietnamese "cột điểm".
- **Grade component** — A weighted part of a course grade, such as coursework at 20%, made of one or more gradebook items. Its weight is set for the whole course offering. Vietnamese "điểm thành phần".
- **Course grade** — A Student's overall result in a class section. It is official once published; after that it changes only through a grade correction. Vietnamese "điểm học phần". _Avoid_: final grade, which is confused with the final exam's mark.
- **Grade correction** — A recorded change to a published course grade, with its reason and who made it. Vietnamese "sửa điểm".
- **Course result** — The outcome of one course within a programme study, derived from its course attempts by the academic rule set. Transcripts and averages use it. Vietnamese "kết quả học phần".
- **Exam** — A midterm or final examination of one course offering, shared by its class sections and held at a set time in set rooms. Instructors run midterms; Testing officers run finals. Vietnamese "kỳ thi".
- **Exam sitting** — One time and one room of an exam, with its list of candidates. It may hold candidates from several exams. Vietnamese "ca thi".
- **Exam bar** — The loss of the right to sit an exam in one enrollment, for example through absence. Vietnamese "cấm thi". _Avoid_: hold.
- **Grade appeal** — A student request to have a published grade or mark reviewed. Vietnamese "phúc khảo".
- **Exam postponement** — A student request to sit an exam at a later session for a justified reason. Vietnamese "hoãn thi".

## Tuition terms

- **Tuition** — The area covering what Students owe and pay for their study. It is not a record. Vietnamese "học phí".
- **Fee rule set** — A dated version of the rules for working out charges, kept apart from the academic rule set. It proposes charges; a Finance officer confirms them in batches. Vietnamese "bộ quy định học phí".
- **Charge** — An amount a Student owes, normally arising from an enrollment. It is corrected by a further entry, never edited. Vietnamese "khoản phải thu".
- **Reduction** — An entry that lowers what a Student owes, such as an exemption. Vietnamese "miễn giảm".
- **Payment** — An entry recording money received from or for a Student. Vietnamese "khoản thanh toán".
- **Balance** — What a Student still owes or has in credit, always calculated from charges, reductions and payments. Vietnamese "số dư".

## Platform terms

- **Hocxa** — The name of the platform, written "Học Xá" in Vietnamese text. Its sites are named by function, never with brands of their own, and an installation shows its university's identity first.
- **Public instance** — The openly hosted copy of the platform that anyone can use with seed data. It represents a fictional university.
- **Installation** — A copy of the platform that one university runs on its own machines, holding only that university's data.
- **Configuration profile** — All the settings of an installation in a form that can be exported and imported, without personal data or secrets. Vietnamese "hồ sơ cấu hình".
- **Bundled service** — A supporting service, such as the mail server or file storage, that ships with every installation and runs on the university's own machines.
- **Replaceable service** — A supporting function, such as the cache or file storage, whose provider an installation can change by configuration. The default provider covers every feature.
- **Adapter** — The part of the platform that connects one replaceable service or external provider to the interface the rest of the platform uses.
- **External provider** — A third-party service a university already uses, such as Microsoft 365 or Google Workspace. The platform never needs one to operate.
- **Integration** — An optional connection through which an installation carries out tasks at an external provider. Off until a System administrator turns it on.
- **Extension point** — A named place where the platform lets a plugin add to or change its behaviour. Vietnamese "điểm mở rộng".
- **Plugin** — A separate package, written by anyone, that works only through extension points. Its author owns it. _Avoid_: module, which is a part of the platform itself.
- **Official plugin** — A plugin maintained by the project and its community and listed in the administration site. Any other plugin is installed by hand.
- **Seed data** — The prepared data a public instance starts with: synthetic, or public data whose licence allows the use. Never personal data about real people.
- **Written permission** — A document signed by someone with authority at a university that names the data, systems, purpose, duration and responsible party it allows.
- **Old system** — A system a university used before the platform, such as Edusoft or Blackboard at HCMIU. The platform never needs one to operate.
- **Migration** — The one-way, verified move of a university's data from an old system into its installation. Not a synchronisation.
- **Cut-over** — The moment a domain's source of truth changes from the old system to the platform.
- **MVP** — The first complete release, also called v1: a fictional university can run one full term on it without any old system.
- **Related system** — A system beside Edusoft and Blackboard that a university uses for campus work, such as request forms, surveys or fee payment at HCMIU.
- **Platform account** — The one account a person uses to sign in to every site of the platform, whatever roles they hold.
- **Licence** — A university's paid, yearly right to run the platform in real operation and receive updates, granted by a written contract. After it expires, the installation becomes read-only once the current term ends. Vietnamese "giấy phép vận hành". _Avoid_: service subscription; "licence" for the public licence.
- **Public licence** — The terms on which anyone may read, study, change and test the source free of charge. It never covers real operation. Vietnamese "giấy phép công khai". _Avoid_: open-source licence.
- **Licence key** — A signed file that tells an installation which licence it runs under and until when. It is evidence of a licence, not the licence itself. Vietnamese "khóa giấy phép".
- **Real operation** — Using an installation for actual teaching or administration, or holding data of real learners in it, at any size. Vietnamese "vận hành thật".
- **Trial** — One free period of real operation per university, at most one term long. Vietnamese "dùng thử".
- **Discontinuation** — The point at which the project counts as stopped: it is archived, or a reported serious vulnerability is still unfixed after 12 months and a final notice. Universities that have paid for at least one year then keep the right to run the platform permanently. Vietnamese "dự án dừng". _Avoid_: using it for a rights holder who has only stopped answering.
- **Automatic renewal** — The free, repeating extension of a university's licence while nobody answers for the project. It ends when a person puts a new update on the default branch. Vietnamese "tự động gia hạn".
- **Security update** — A release that only fixes vulnerabilities. It installs itself even when automatic updates are off. Vietnamese "bản vá bảo mật".
- **Telemetry** — Usage figures and diagnostics, aggregated on the university's machines and tied to no person, that an installation sends to the project to improve the platform. On by default; the university can switch it off. Vietnamese "số liệu sử dụng và chẩn đoán".

## Delivery terms

- **Copied code** — Code taken from another project into this repository, changed or not, with its source and licence recorded. A package dependency is not copied code.
- **Reference-only source** — A project that may be studied but never copied from.
- **Contributor agreement** — The terms a person accepts once before their first contribution. They keep their copyright and let the project use, relicense, sell and transfer the work. Vietnamese "thỏa thuận đóng góp". _Avoid_: sign-off, Developer Certificate of Origin.
- **Low-trust PR** — A pull request that only the owner merges, because it touches sign-in, authorisation, grades, tuition, registration, personal data, migration, module boundaries, CI, branch protection or the delivery workflow, or contains copied code. A doubtful case is low trust.
- **High-trust PR** — Any other pull request. It merges without the owner once an independent review and CI pass. The name describes the change, not its author.
