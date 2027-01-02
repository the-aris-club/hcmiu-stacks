# ADR 0010: Self-contained installations, data in Vietnam by default

- Status: Accepted; security updates and licence keys are added by [ADR 0014](0014-adoption-and-customisation.md), telemetry by [ADR 0016](0016-aggregated-telemetry-on-by-default.md)
- Date: 2027-01-02
- Builds on: [ADR 0007](0007-independent-project-and-data-boundary.md), [ADR 0009](0009-mvp-full-term-on-one-platform.md)

## Context

Each university runs its own installation. Established open-source learning platforms are hard to self-host. Vietnamese law treats storage abroad and the use of foreign platforms as cross-border transfers with their own dossier, and security level 3 is the design target. Many universities already use Microsoft 365 or Google Workspace.

## Decision

- An installation needs only Linux and Docker Compose. The small layout is one machine; the production layout separates web, application and data across machines or network zones, using the same images. Kubernetes is not required.
- Every required service, including the database, file storage and outgoing mail server, ships as an open-source image with a tuned configuration. None depends on one vendor's proprietary service.
- Databases, files, logs and backups stay in Vietnam by default. Foreign services are off until an administrator records a transfer assessment. What an installation may send to the project is set in [ADR 0016](0016-aggregated-telemetry-on-by-default.md).
- Integrations with external providers are optional. The platform works fully without them.
- The public instance runs on its own server in Vietnam.

Rejected: requiring Kubernetes, building on one cloud's managed services, and requiring each university to bring its own mail and storage.

## Consequences

- The project must ship security updates for every bundled service, not only its own code.
- Mail sent directly from a new server may be blocked or marked as spam, so the installer checks the mail set-up and a university may route mail through its own provider.
- Software cannot verify where a server stands; the location remains the university's responsibility.
