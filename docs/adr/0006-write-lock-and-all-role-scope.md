# ADR 0006: Writes are locked by default; scope covers all roles

- Status: Accepted
- Date: 2027-01-02
- Amends: [ADR 0005](0005-blackboard-authenticated-student-layer.md) (student layer was read-only)

## Context

The libraries now aim to cover everything a Student, Instructor, or Administrator normally does on Blackboard and Edusoft. Only Student credentials exist, there is no Learn REST key, and writes are never exercised on the live systems. The Edusoft client already exposed write methods that would act on the live portal by default.

## Decision

- Clients may implement writes, but every write throws unless the caller constructs the client with `allowWrites: true`.
- The lock sits where requests are sent. Because WebForms postbacks and AjaxPro use POST for reads too, POSTs are judged against an allowlist of known reads; anything unrecognised counts as a write.
- On the Blackboard web, GET is not assumed safe: some links detach portal modules or start attempts. Without `allowWrites`, GETs must also match a list of read-only pages and actions. REST and Edusoft GETs are treated as reads.
- Tests enable `allowWrites` only against loopback emulators.
- Behaviour never observed live is labelled `inferred`, `synthetic`, or `unknown`. A write without request evidence is not implemented.
- Instructor and Administrator coverage on Blackboard goes through the Learn REST API. On Edusoft it requires real evidence; the Student account is never used to probe those pages.

Rejected: writes only in the emulator (the libraries would never be usable when authorisation exists) and a loopback-only lock (same problem, with more machinery).

## Consequences

- Breaking change for existing Edusoft write callers.
- A new read POST, or a new Blackboard web page, must be added to the allowlist before it works.
- The lists are built from observed and emulated pages. A listed page could still have a side effect nobody has seen, such as marking an announcement as viewed.
