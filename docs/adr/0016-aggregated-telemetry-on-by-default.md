# ADR 0016: Aggregated telemetry, on by default

- Status: Accepted
- Date: 2027-01-03
- Changes: [ADR 0010](0010-self-contained-installations.md) and [ADR 0014](0014-adoption-and-customisation.md), which said that installations send nothing to the project

## Context

The project needs to see where people get stuck and what breaks, and universities rarely report it. But universities own their data, and Vietnamese law treats tracking a person's online activity as sensitive personal data, even when the name is replaced by a code.

## Decision

- An installation with a network connection sends usage figures and diagnostics by default, in real operation too.
- Everything is aggregated on the university's own machines first. Raw action sequences never leave them and are deleted once aggregated. Groups of fewer than 20 people are dropped.
- Sent: feature use, common paths between screens, abandoned steps, time per step, searches without results as a count, areas pressed, device, browser and language, speed, error codes, version and machine set-up.
- Never sent: identities, IP addresses, session codes, typed text, one person's actions, grades, tuition, rosters, student numbers, or any content or operational figures of the university.
- Nothing is sent before the administrator has been told. The administrator can see exactly what is sent and switch it off at any time, losing no feature, update or support.
- Figures carry a random installation code that is not tied to the university's name. They are kept in Vietnam for at most 12 months, never sold or shared, and never used to check licences or student numbers.
- Support that needs real data is separate: a written agreement for each case, for the shortest time needed.

Rejected: off by default (too few universities would take part), mandatory (many would refuse, and an offline installation could not comply), and sending each person's actions under a code (still personal data).

## Consequences

- Aggregating on the university's machines is itself data processing. The contract must allow it and users must be told. A lawyer confirms this before telemetry ships.
- The project cannot follow one person's problem through telemetry; that needs support or volunteers.
- Error reports must be filtered for personal data before sending, and tests must prove it.
