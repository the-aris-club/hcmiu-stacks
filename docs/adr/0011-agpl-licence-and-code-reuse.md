# ADR 0011: AGPL-3.0-or-later, paid services instead of paid licences

- Status: Being replaced. The platform is no longer AGPL; see [ADR 0014](0014-adoption-and-customisation.md) and [the licence ticket](https://github.com/the-aris-club/hocxa-lms/issues/45). Until that is settled, copy no GPL or AGPL code. The rules on permissive sources, recording copied code, and Edusoft and Blackboard still apply.
- Date: 2027-01-02

## Context

The repository is public without a licence, so nobody else may reuse it. The owner wants to adapt open-source LMS interfaces, have universities adopt and extend the platform, and have organisations pay. Requiring organisations to pay for the right to use the software would stop it being open source, rule out copying GPL and AGPL code, and need contributor agreements.

## Decision

- The platform is licensed AGPL-3.0-or-later. Anyone may run it free of charge, organisations included. Income comes from yearly service subscriptions, never from licences. Nothing is sold before v1, and a suitable legal entity must exist before the first contract.
- The API specification and API client are Apache-2.0, so connecting another system raises no AGPL question. They contain no code copied from GPL or AGPL sources. Documentation is CC BY 4.0. Synthetic data made by the project is CC0.
- Contributors keep their copyright, stated as "Hocxa contributors". They sign off under the Developer Certificate of Origin; there is no contributor licence agreement. AI-written code is accepted when a person signs off and answers for it. The owner has authorised agents to add the owner's sign-off to pull requests made on the owner's behalf.
- Prefer a package dependency, then copying a single component or screen. Never fork a whole application.
- Code may be copied from MIT, BSD, ISC, Apache-2.0, ECL-2.0, GPL-3.0 and AGPL-3.0 sources. Canvas is a last resort: its public source looks stalled and it is AGPL version 3 only.
- Reference only: GPL-2.0-only sources, sources with an unclear licence, and the Open edX translations until counsel confirms their use.
- Nothing is copied from Edusoft or Blackboard. No other project's name, logo or brand theme is carried over.
- Copied code is recorded in `THIRD_PARTY_NOTICES.md` with its source repository, commit, licence and affected files, and keeps its original notices. CI checks dependency licences. A pull request that copies outside code is low trust. Every site links to the source of the exact version it runs.

Rejected: a permissive licence (allows closed versions and rules out most LMS screens), paid modules on an open core (needs contributor agreements and invites doubt about what is held back), and free for individuals with organisations required to pay (not open source).

## Consequences

- A university that runs a modified version must offer that source to its users. Data and secrets are not source code.
- A university may run the platform without ever paying.
- Moving to a permissive or paid licence later would need every contributor's consent and the removal of copied GPL and AGPL code.
- A combination containing Canvas code stays on AGPL version 3.
- This is an engineering reading of the licences, not legal advice. Counsel should confirm the AGPL's reach across frontend and backend, and the protection of screen designs in Vietnam.
