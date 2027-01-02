# ADR 0015: Source-available licence, yearly contracts and permissive-only code reuse

- Status: Accepted
- Date: 2027-01-03
- Replaces: [ADR 0011](0011-agpl-licence-and-code-reuse.md)
- Builds on: [ADR 0014](0014-adoption-and-customisation.md)

## Context

The platform is a commercial product whose source is public. No existing licence fits: the PolyForm Noncommercial and Strict licences let educational institutions use the software free, PolyForm Internal Use lets everyone do so, and the Business Source License turns each version into GPL-compatible code within four years. Vietnamese law asks for a written licence contract with set contents, treats a copyright licence as lasting for a term, and gives an unregistered club no legal personality.

## Decision

**Licence**

- The project writes its own licence, the Hocxa Source-Available License. It is never called open source.
- Reading, studying, changing, testing with synthetic data and contributing are free. Real operation needs a yearly written contract, whoever runs the installation and however small it is. The contract, not the licence key, carries the right.
- One free trial with real data per university, for at most one term.
- Changed code is shared only through GitHub forks and pull requests. Nobody else publishes builds, resells the platform or uses its name for a changed version.
- Unlicensed operation gets written notice and 30 days to buy or stop. There is no remote lock.
- One package holds every feature. Price bands follow the number of current students, which the university declares itself. The owner signs and renews contracts by hand; no renewal site is built.
- The Vietnamese version of every legal document prevails.

**If the project stops**

- It counts as stopped when the rights holder archives it, or when a reported serious vulnerability stays unfixed for 12 months and for 60 more days after a university's final notice.
- Every university that has paid for at least one year, and was not terminated for its own breach, may then remove the key check and run and change the platform for its own use, permanently and without asking.
- If nobody answers a university's written request for 90 days, and a second one for 90 more, its licence renews itself free of charge until a person puts a new update on the default branch. It then has until the end of the term, and at least 60 days, to sign again.
- Publishing or selling it still needs the whole project to be bought. A new owner must honour those universities' rights.

**Ownership and contributions**

- The owner holds the copyright personally until a company exists, then transfers it before the first paid contract. The Aris Club is a brand name, not a legal party.
- Contributors keep their copyright and sign a contributor agreement once. It lets the project relicense, sell and transfer their work, without payment. It replaces the Developer Certificate of Origin. No outside pull request is merged before it exists.
- Contributors answer for what they submit, reviewed or not. Anyone who knowingly submits malicious code may be banned permanently, after being told the reason and given one chance to explain.
- AI-written code is accepted when a person answers for it. The human design and decisions behind it are recorded, because Vietnamese law protects AI-assisted work only where a person contributed decisively.

**Code reuse**

- Copying is allowed from MIT, BSD, ISC, Apache-2.0 and ECL-2.0 sources, recorded in `THIRD_PARTY_NOTICES.md` with repository, commit, licence and files.
- MPL-2.0 packages may be used unchanged. The owner decides on each LGPL package.
- GPL, AGPL, SSPL, Business Source, non-commercial and unlicensed sources are reference only. That includes Canvas, Moodle LMS, Chamilo and the Open edX learner apps.
- CI refuses dependencies outside this list. A pull request that copies outside code is low trust. Nothing is copied from Edusoft or Blackboard.
- The API specification, API client and plugin SDK are Apache-2.0, documentation is CC BY 4.0, and synthetic data is CC0. Everything else, the Edusoft and Blackboard packages included, falls under the project's licence.
- Bundled services keep their own licences, run unchanged in separate containers, and are pulled from their publishers rather than redistributed.

Rejected: a contributor copyright assignment (a heavier demand than the project needs), feature tiers (invites doubt about what is held back), and turning old versions into open source after some years.

## Consequences

- Universities' rights if the project stops or goes silent do not depend on anyone being available to issue a key. The software therefore needs a self-renewal that works without one; its design belongs to [Decide the system architecture and module boundaries](https://github.com/the-aris-club/hocxa-lms/issues/23).
- One neglected vulnerability can end licence income for good, so open serious reports must be tracked against the 12-month limit.
- Unlicensed operation may go unnoticed, because telemetry is never used to check licences.
- An offline installer that contains Stalwart or ClamAV would make the project their distributor, with duties to supply source. Stalwart's default image also contains files that may not be redistributed.
- Most ready-made LMS screens can no longer be copied; Paragon, Instructure UI, the Moodle App, Sakai, OpenOlat and Artemis remain usable.
- The legal texts are drafts until a Vietnamese lawyer approves them. That must happen before the first paid contract, not before code is written.
