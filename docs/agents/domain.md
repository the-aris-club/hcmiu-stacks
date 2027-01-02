# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase. This repo is **multi-context**: every folder in `apps/` and `packages/` is a context.

## Before exploring, read these

- **`GLOSSARY-MAP.md`** at the root: lists every context and how they relate.
- **`GLOSSARY.md`** at the root: shared and platform terms.
- **`GLOSSARY.md` and `AGENTS.md`** of each app or package you are about to work in.
- **ADRs** that touch the area: `docs/adr/` for system-wide decisions, `<app or package>/docs/adr/` for decisions that affect only that context.

ADRs 0003 to 0005 concern one package each but predate this layout; they stay in `docs/adr/` so existing links keep working. If a context has no `docs/adr/`, proceed silently: `/domain-modeling` creates it with the first decision.

## File structure

```
/
├── AGENTS.md
├── GLOSSARY-MAP.md
├── GLOSSARY.md                        ← shared and platform terms
├── docs/adr/                          ← system-wide decisions
├── apps/
│   └── <app>/
│       ├── AGENTS.md
│       ├── GLOSSARY.md
│       └── docs/adr/                  ← decisions for this app only
└── packages/
    ├── blackboard/
    │   ├── AGENTS.md
    │   └── GLOSSARY.md
    └── edusoft/
        ├── AGENTS.md
        └── GLOSSARY.md
```

## Adding an app or package

In the same change, create its `AGENTS.md` and `GLOSSARY.md` and add it to `GLOSSARY-MAP.md`. `AGENTS.md` holds only what an agent cannot see from the code: commands, boundaries and traps. `GLOSSARY.md` may start with just its heading and one-sentence description.

## Where a term goes

- Used by one context: that context's `GLOSSARY.md`.
- Used by two or more, or a platform-wide concept: the root `GLOSSARY.md`.
- Defined in exactly one file. When a term becomes shared, move it instead of copying it.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in the relevant glossary. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in a glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR 0006 (writes are locked by default), but worth reopening because…_
