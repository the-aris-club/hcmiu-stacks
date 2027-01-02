# Glossary Map

Each app and package is a context with its own `GLOSSARY.md`. Read the shared glossary plus the ones your work touches.

## Contexts

- [Shared](./GLOSSARY.md): evidence, write lock, roles, delivery and platform terms used everywhere
- [Edusoft](./packages/edusoft/GLOSSARY.md): client, parsers and emulator for HCMIU's academic portal
- [Blackboard](./packages/blackboard/GLOSSARY.md): clients, parsers and emulator for HCMIU's learning management system

## Relationships

- **Shared → all**: a context uses shared terms as defined and never redefines them
- **Edusoft ↔ Blackboard**: independent; neither package imports the other
- **Edusoft, Blackboard → platform**: both describe an old system. Their terms are not platform vocabulary, and the platform never needs them to operate ([ADR 0008](./docs/adr/0008-standalone-system-of-record.md))
