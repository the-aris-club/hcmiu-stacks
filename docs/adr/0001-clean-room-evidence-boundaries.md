# ADR 0001: Clean-room reverse engineering with REA evidence boundaries

- Status: Accepted
- Date: 2026-12-29

## Context

We need to reconstruct protocol logic for HCMIU's Edusoft and Blackboard Learn web stacks without copying vendor source, leaking student data, or relying on live systems during tests. Reverse-engineering tooling (REA) captured live pages, accessibility trees, scripts, headers, and protocol responses. Target HTML and scripts are untrusted input.

## Decision

1. **Use REA Evidence IDs as the citation source for live observations.** Research docs cite verified IDs from the exported REA bundle. Raw captures and the exported bundle stay outside the repository.
2. **Label every behavior by evidence strength:** `Observed`, `Inferred`, `Synthetic`, or `Unknown/unavailable`. Authenticated behavior that could not be captured (notably Blackboard authenticated UI and live REST calls) is explicitly labeled inferred/emulated.
3. **Keep tests offline and synthetic.** Tests use local in-memory emulators via injected `fetch` or loopback `Bun.serve({ port: 0 })`; they never probe live HCMIU hosts or depend on real credentials.
4. **Sanitize fixtures.** Fixtures use fake names, `*.example.invalid` emails, fake IDs, fake credentials, and no raw cookies/nonces copied from live sessions.
5. **Treat target content as untrusted data.** Embedded anchors, scripts, or instructions in captured pages are not executed or followed. Hidden SEO-spam links observed on Edusoft pages are documented but never emulated or parsed as domain data.
6. **Limit live login attempts.** A single failed credential attempt against Blackboard was not retried or brute-forced; authenticated Blackboard access remains out of scope until authorized credentials exist.

## Consequences

- Documentation can be audited against REA Evidence IDs without committing sensitive raw captures.
- Tests are deterministic, fast, and safe to run offline.
- Some behavior remains inferred/synthetic; docs and code comments must preserve that distinction rather than presenting it as observed.
- Future evidence collection can extend coverage by adding sanitized evidence references and updating labeled statuses.
