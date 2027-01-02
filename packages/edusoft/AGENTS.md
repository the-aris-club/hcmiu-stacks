# @hocxa/edusoft

Client, parsers and synthetic emulator for the Edusoft portal. Vocabulary: [GLOSSARY.md](GLOSSARY.md).

## Commands

Run from this folder:

- `bun test`, or `bun test test/<name>.test.ts` for one file
- `bun run check-types` (`lint` runs the same check)
- `bun run dev`: synthetic emulator on `127.0.0.1:4010`

## Boundaries

- No runtime dependencies, and no import from `@hocxa/blackboard`.
- Tests reach loopback only; `scripts/test-guard.ts` blocks every other host. Never point code or tests at the live portal.
- Writes throw unless the client is built with `allowWrites: true`, which is for emulators only. A new read POST must be added to `src/write-guard.ts` before it works ([ADR 0006](../../docs/adr/0006-write-lock-and-all-role-scope.md)).
- Label behaviour as observed, inferred, synthetic or unknown, and update [the research notes](../../docs/research/edusoft.md) and [coverage matrix](../../docs/coverage.md) when it changes.
- Fixtures hold synthetic data only.

## Traps

- Odd registration behaviour (the ignored field 20, the delete substring slicing, the campus warning that does nothing) copies the live portal on purpose. Do not clean it up ([ADR 0003](../../docs/adr/0003-edusoft-webforms-ajaxpro-client.md)).
- Live pages contain hidden spam links. Parsers filter them; never follow or emulate them.
- Live markup is malformed. Use the parser in `src/html.ts`, not a strict one.
