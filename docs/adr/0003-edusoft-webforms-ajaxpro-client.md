# ADR 0003: Edusoft uses a tolerant parser plus WebForms/AjaxPro protocol layers

- Status: Accepted
- Date: 2026-12-29

## Context

Observed Edusoft pages are ASP.NET WebForms output with deeply nested tables, malformed closing tags, hidden injected links, Vietnamese text, and AjaxPro callbacks carrying complex pipe-delimited state. Generic DOM parsers are heavy and may normalize away markup quirks needed to understand observed page structure. Registration behavior is encoded in client callbacks with subtle ordering and callback quirks.

## Decision

Implement a small dependency-free HTML/WebForms/AjaxPro stack inside `@hcmiu-stacks/edusoft`:

1. **Tolerant HTML-lite parser** (`html.ts`, `entities.ts`):
   - Parses attributes, entities, raw script/style text, void elements, and auto-closing table cells/rows.
   - Scopes `td/th/tr` auto-close recovery to table boundaries to handle observed malformed nested TKB tables.
   - Provides rowspan-aware `tableMatrix` and header-based table discovery.
2. **HTTP and cookie session** (`http.ts`):
   - `MemoryCookieJar` supports host/path scoping, expires/max-age, and cookie clearing.
   - `HttpSession` performs manual redirect following with cookie updates and timeouts.
3. **WebForms helper layer** (`webforms.ts`):
   - Extracts form action, method, and controls including hidden fields/ViewState.
   - Builds post data from current form state, adding `__EVENTTARGET`/`__EVENTARGUMENT` and field overrides.
4. **AjaxPro client** (`ajaxpro.ts`):
   - Serializes AjaxPro JSON arguments (including AjaxPro date handling), sends required headers, parses `{value}` and `{error}` envelopes, and maps remote errors to `AjaxProRemoteError`.
   - Uses an allowlist of observed proxy URLs/methods.
5. **Faithful domain ports**:
   - `registration/config.ts`: 32-field configuration parser with the client-hardcoded field-20 message rule.
   - `registration/catalog.ts`: 13-field checkbox payload parser/serializer and catalog schedule rendering/parsing.
   - `registration/decision.ts`: `parseSelectionResponse` centralizes the 39-field layout (ignoring field 20) and `interpretSelectionResponse` mirrors the observed callback order and quirks.
   - `registration/flows.ts`: callback interpreters for duplicate/save/delete/filter/persist operations, including the observed delete substring quirk and campus warning no-op.
6. **Client orchestration** (`client.ts`):
   - Re-reads login page state before submitting credentials, maps `err=serveroverload`/`err=sessionreuse` and failed-login pages to typed `EdusoftLoginError` codes, clears the cookie jar in `finally` on logout, and exposes page/registration methods.

Observed evidence anchors include Edusoft root and registration page captures `ev_041dee348501d42e110e07161037f2ff7646f85248bde8ff1708a9af301bcd52`, `ev_51b015b31b9c484bf15bc6e1337a011284bea8bfc89a984fa74dd43aa9b30765`, `ev_eee264738512c450e5cf2ca9bc514eef4aaaa41b38c37b2c2794bb251d7238e7`, `ev_93bfccfcbac5023b89240290023a8343b0196d9de9a899c41489f86ec39313f8`, script view `ev_16d68456194530175a64573ad617e2bebeb5ab22e83fa1fe5595fcff2ab31ba4`, and session observation `ev_1c955adc469b600036b0b733e6704d0b7f70e69818c565a4798c5b017d0e81f2`. Page captures are listed in `docs/research/edusoft.md`.

## Consequences

- Parser and protocol helpers have no external runtime dependencies and handle observed malformed markup deterministically.
- Domain quirks are documented and tested rather than “cleaned up” in a way that would diverge from observed behavior.
- Registration decision order is centralized and unit-tested field by field; new observed branches can be added in one place.
- Because pages contain untrusted injected links, page parsers only query controls/rows by known IDs/names and never navigate arbitrary anchors.
