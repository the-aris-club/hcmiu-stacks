# ADR 0007: Independent project, no real data without written permission

- Status: Accepted; "open-source" and ownership by The Aris Club no longer apply, see [ADR 0015](0015-source-available-licence-and-code-reuse.md)
- Date: 2027-01-02

## Context

The platform is meant to replace HCMIU's Edusoftweb and Blackboard and to be adopted by other universities. HCMIU has made no known commitment to it. Processing real people's data brings the full personal data regime, and waiting for the university would stall the project.

## Decision

- The project is an independent open-source product owned by The Aris Club. HCMIU is the first target, not a sponsor. The project does not speak for the university.
- All roles may be built without permission. A public instance runs on seed data for a fictional university, with pre-made accounts only. It never connects to the real Edusoft or Blackboard and never asks for an HCMIU password.
- Universities run their own installations, delivered as Docker images with an installer and an updater.
- Shared data is synthetic, or public data whose licence allows the use and which holds no personal data about real people.
- The owner's own account data stays on the owner's machine, used only to check parsers, with other people's details removed.
- Any other real data, or connecting real systems for anyone else, needs written permission signed by someone with authority at the university. It unlocks only the data, systems, purpose and period it names.
- The university is approached only after v1 is complete.

Rejected: planning as a proposal that depends on the university's acceptance (silence would end the project), and using data from consenting student volunteers (legal duties before anyone is set up to carry them).

## Consequences

- v1 is built without answers from the university. Unconfirmed rules are labelled as assumed and must be configurable.
- Late contact risks rework when real rules and processes differ from the assumptions.
- A refusal by HCMIU does not stop the project.
