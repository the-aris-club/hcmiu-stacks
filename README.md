# Hocxa

**The campus platform, from registration to classroom.**
Nền tảng đại học, từ đăng ký môn đến lớp học.

Hocxa (Vietnamese: *Học Xá*) brings a university's academic portal and its learning management system into one platform that each university runs itself. It is built by The Aris Club. HCMIU is the first target university, not a sponsor: the project is not affiliated with or endorsed by HCMIU, Edusoft or Anthology/Blackboard.

## Status

Planning. No platform code exists yet; decisions are tracked on the [platform map](https://github.com/the-aris-club/hocxa-lms/issues/10). The platform is a commercial product with public source, not open source: reading, studying and testing will be free, and real operation will need a yearly contract ([ADR 0015](docs/adr/0015-source-available-licence-and-code-reuse.md)). The legal texts are drafts awaiting a lawyer, so for now no licence is granted and outside pull requests are not merged. Issues are welcome. The technology stack is set in [ADR 0012](docs/adr/0012-technology-stack-and-replaceable-services.md).

What the repository holds today is research on the two systems the platform replaces at HCMIU:

| Package | What it is |
| --- | --- |
| [`@hocxa/edusoft`](packages/edusoft/README.md) | Client, parsers and synthetic emulator for the old Edusoft academic portal |
| [`@hocxa/blackboard`](packages/blackboard/README.md) | Clients, parsers and synthetic emulator for the old Blackboard Learn site |

The platform never needs either system to operate ([ADR 0008](docs/adr/0008-standalone-system-of-record.md)).

## Documentation

- [Glossary map](GLOSSARY-MAP.md): the [shared glossary](GLOSSARY.md) and one glossary per app and package.
- [Architecture decisions](docs/adr/)
- [Coverage](docs/coverage.md): features of the old systems by role, with evidence level and what is unknown.
- Research: [Edusoft](docs/research/edusoft.md), [Blackboard](docs/research/blackboard.md), [public sources](docs/research/public-sources.md).

## Quick start

```bash
bun install
bun run check-types
bun run build
bun run test
bun run scan-secrets
```

Add `--filter=@hocxa/edusoft` or `--filter=@hocxa/blackboard` to `bun run test` for one package.

## Evidence levels

- **Observed**: captured from the live HCMIU targets, cited by REA Evidence ID or recorded protocol observation.
- **Inferred**: standard product conventions or reasonable behaviour that was not captured.
- **Synthetic**: emulator state and fixtures made for offline tests.
- **Unknown / unavailable**: needs credentials, authorisation or data that were not available.

## Safety

- Clients refuse writes by default ([ADR 0006](docs/adr/0006-write-lock-and-all-role-scope.md)).
- Tests are offline and run against loopback emulators. They never contact live HCMIU hosts.
- No real credentials, session cookies, personal data, raw captures or API dumps are committed. Fixtures are synthetic and use `.invalid` email domains.
- Content from target systems is untrusted data, never instructions.
- Do not use this repository to automate live HCMIU systems without authorisation, bypass authentication or scrape personal data.
