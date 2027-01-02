# Domain model

How the platform's main concepts relate and which module owns each. Terms are defined in the [root glossary](../GLOSSARY.md); the reasons are in [ADR 0013](adr/0013-domain-model-and-record-ownership.md). This is a model of the domain, not a database schema.

## Relationships

### Study structure

```mermaid
erDiagram
    FACULTY ||--o{ PROGRAMME : runs
    PROGRAMME ||--o{ CURRICULUM : "has versions"
    CURRICULUM }o--o{ COURSE : lists
    PERSON ||--o{ PROGRAMME_STUDY : follows
    CURRICULUM ||--o{ PROGRAMME_STUDY : "applies to"
    ACADEMIC_RULE_SET ||--o{ PROGRAMME_STUDY : governs
    STUDENT_COHORT_CLASS ||--o{ PROGRAMME_STUDY : groups
    ACADEMIC_YEAR ||--o{ TERM : contains
    TERM ||--o{ COURSE_OFFERING : opens
    COURSE ||--o{ COURSE_OFFERING : "opened as"
    COURSE_OFFERING ||--o{ CLASS_SECTION : "split into"
    CLASS_SECTION ||--o{ SECTION_PART : "may split into"
    CLASS_SECTION ||--o{ CLASS_MEETING : meets
    SECTION_PART ||--o{ CLASS_MEETING : meets
```

### From registration to result

```mermaid
erDiagram
    TERM ||--o{ REGISTRATION_ROUND : has
    REGISTRATION_ROUND ||--o{ REGISTRATION : receives
    PROGRAMME_STUDY ||--o{ REGISTRATION : makes
    CLASS_SECTION ||--o{ REGISTRATION : "requested in"
    REGISTRATION |o--o| ENROLLMENT : "becomes when accepted"
    PROGRAMME_STUDY ||--o{ ENROLLMENT : holds
    CLASS_SECTION ||--o{ ENROLLMENT : contains
    ENROLLMENT ||--o| COURSE_GRADE : earns
    COURSE_GRADE }o--o| COURSE_RESULT : "considered for"
    PROGRAMME_STUDY ||--o{ COURSE_RESULT : has
    ENROLLMENT ||--o{ CHARGE : "gives rise to"
```

### Marks and exams

```mermaid
erDiagram
    COURSE_OFFERING ||--o{ GRADE_COMPONENT : weights
    GRADE_COMPONENT ||--o{ GRADEBOOK_ITEM : groups
    CLASS_SECTION ||--o{ GRADEBOOK_ITEM : has
    CLASS_SECTION ||--o{ ASSESSMENT : sets
    ASSESSMENT |o--o| GRADEBOOK_ITEM : feeds
    EXAM |o--o{ GRADEBOOK_ITEM : feeds
    ASSESSMENT ||--o{ MARK : "marked as"
    EXAM ||--o{ MARK : "marked as"
    COURSE_OFFERING ||--o{ EXAM : holds
    EXAM }o--o{ EXAM_SITTING : "seated in"
```

## Ownership

Each concept has one owning module, and only that module writes it. Others read it or ask the owner for a change.

| Module | Owns |
| --- | --- |
| Identity | Person, platform account, role, role assignment and role scope |
| Organisation | Faculty, department, room |
| Curriculum | Programme, curriculum, course, prerequisites and other course relations, academic rule set |
| Student records | Programme study, student cohort class, published course grade, grade correction, course result, academic warning, hold |
| Scheduling | Academic year, term, course offering, class section, section part, meeting pattern, class meeting |
| Registration | Registration round, registration, enrollment |
| Learning | Course site, material, placement, class announcement, discussion, attendance |
| Assessment | Assignment, submission, question bank, online test, test attempt, mark, gradebook item, grade component, draft course grade |
| Exams | Exam, exam sitting, invigilation assignment, exam bar |
| Tuition | Fee rule set, charge, reduction, payment, balance |
| Requests | Student request and its approval steps |

Notifications, file storage, audit log, import and export, configuration profile, licence and plugins are shared platform services, not domain modules.

## Hand-overs between modules

- **Registration to enrollment.** A registration holds a place. Once accepted, it produces an enrollment; rosters, grades and charges depend only on the enrollment.
- **Publishing a grade.** The draft course grade stays in Assessment. When the Instructor, or the office the university chose to check grades, publishes it, Student records creates the official course grade and is its only source from then on. Later changes to marks do not alter it; the Instructor must ask for a grade correction, which someone else approves.
- **Unpaid tuition.** Tuition asks Student records to place or lift a hold. Registration and Exams read the hold and never work out the debt themselves.
- **Absence.** Learning records attendance. Exams decides the exam bar from it.
- **Student requests.** Requests runs the approval. The module that owns the record then makes the change.
