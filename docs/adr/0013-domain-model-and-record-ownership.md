# ADR 0013: One domain model, each record owned by one module

- Status: Accepted; who publishes a course grade is extended by [ADR 0014](0014-adoption-and-customisation.md)
- Date: 2027-01-02
- Builds on: [ADR 0008](0008-standalone-system-of-record.md), [ADR 0009](0009-mvp-full-term-on-one-platform.md)

## Context

The platform joins what Edusoft and Blackboard keep apart: academic records and online teaching. International standards cover only part of it. Edu-API 1.0 has no separate class section, and neither it nor OneRoster 1.2 models registration as a request. Rules also differ by admission cohort: the same score can pass under one regulation and fail under another. Little is known about the staff side of HCMIU's systems.

## Decision

Terms are defined in the [glossary](../../GLOSSARY.md); relationships and the full ownership list are in the [domain model](../domain-model.md).

- **Own model.** Edu-API is a reference vocabulary. Edu-API and OneRoster are mapped in adapters, and their names stay out of the core.
- **Course offering and class section are separate.** Students register for and are enrolled in a class section. A lab group is a section part under the same enrollment.
- **Registration is not enrollment.** A registration is a request; an enrollment is membership. Nothing else depends on a registration.
- **Person, programme study and platform account are separate.** Curriculum, rule set, results and warnings belong to the programme study, so changing programme or returning does not rewrite history.
- **Rules follow the student, not the class.** Raw marks are stored. Pass or fail, letters and averages are derived from each programme study's academic rule set.
- **Marks have layers.** Mark, gradebook item, grade component and course grade stay distinct. Every course attempt is kept, and the course result is derived from them.
- **Tuition is a ledger.** Entries are added, never edited, and the balance is always calculated.
- **Identifiers carry no meaning.** Internal identifiers are never reassigned. Student numbers and old-system codes are external identifiers.
- **One owner per record.** Eleven modules (Identity, Organisation, Curriculum, Student records, Scheduling, Registration, Learning, Assessment, Exams, Tuition, Requests) each write only what they own. A course grade passes from Assessment to Student records when it is published.

Rejected:

- Edu-API or OneRoster as the schema: no registration workflow and no weekly timetable.
- One record for registration and enrollment with a status: every roster, grade and fee query would have to exclude pending requests.
- Grading rules set per class: students from different cohorts can share a class.
- One gradebook that is also the official record: a later edit to a mark could silently change a transcript.

## Consequences

- How modules are packaged, communicate and are checked is still to be decided.
- More concepts to learn than in a simple course system. The interface should hide those a user does not need.
- Import and export need explicit mapping to each standard.

**Assumed, to confirm with the university:**

- Lab groups are chosen together with the class section, not registered or charged separately.
- Edusoft's "Ghép thi" means candidates of different exams share a sitting.
- Component weights are the same for every student in a course offering. This may fail when cohorts under different regulations share one.
- Instructors, not the testing office, run scheduled midterms.
- A student number belongs to a programme study, so a readmitted student may get a new one.
