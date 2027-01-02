# ADR 0009: MVP runs a full term, related systems become part of the platform

- Status: Accepted
- Date: 2027-01-02
- Builds on: [ADR 0007](0007-independent-project-and-data-boundary.md), [ADR 0008](0008-standalone-system-of-record.md)

## Context

The MVP replaces Edusoftweb and Blackboard, but nothing is known about the staff side of Edusoft, so parity cannot be checked. HCMIU's systems are also separate from each other: each has its own account, interface, way of working and backend, which the owner reports as a major difficulty for users.

## Decision

- The MVP is done when a fictional university can run one full term on the platform without any old system: opening classes, registration, teaching, exams, final grades and tuition.
- Functions now spread over related systems are redesigned as part of the platform, with the same accounts, interface, interaction patterns, backend and data. Old systems are not embedded or wrapped, and their processes are not copied as they are. This also binds work after the MVP; it adds no system to the MVP.
- One account signs a person in to every site of the platform.
- Third-party services (payment gateways, Teams, Turnitin) stay external. Where the service allows it, people use them from inside the platform. The platform works fully without them.

Rejected: feature parity with the old systems (not verifiable), a student-only viewer (replaces nothing), and a portal linking separate systems (keeps the fragmentation).

## Consequences

- The MVP needs every role, including staff functions designed from assumptions that must stay configurable.
- Each related system brought in later costs a redesign, not only an integration.
