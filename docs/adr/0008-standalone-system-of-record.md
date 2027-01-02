# ADR 0008: Standalone system of record, migration as a separate step

- Status: Accepted
- Date: 2027-01-02
- Builds on: [ADR 0007](0007-independent-project-and-data-boundary.md)

## Context

The first phase could have been a new interface reading Edusoft and Blackboard, or a system that owns its data. An overlay would serve only the owner's account, show nothing from the staff side, and shape the domain model around Edusoft. It would also mean holding users' passwords for the old systems. No read-only delegated access for students is known, so a stored password gives full control of the account, and signing in again on the user's behalf requires keeping it in recoverable form.

## Decision

- The platform is the system of record from the first release. It runs on seed data until a university migrates, and it never needs an old system to operate.
- The platform has its own account system. No installation ever asks for or stores a user's Edusoft or Blackboard password.
- Data moves one way, from old to new, as a migration outside the running platform. Nothing is written back. At any time each domain has one source of truth: the old system before its cut-over, the platform after.
- Migration is done per university: an agent, equipped with skills and tools we write for it, studies the old system and its database and writes migration scripts, which must be verified against the source. This needs written permission (ADR 0007).

Rejected: a read-only overlay as the first phase, two-way synchronisation, and built-in runtime connectors to the old systems.

## Consequences

- The first release does not show HCMIU students their real timetable or grades.
- `@hcmiu/edusoft` and `@hcmiu/blackboard` stay separate libraries; the platform does not depend on them at runtime.
- The platform must carry the work of running accounts itself: activation, recovery and security.
