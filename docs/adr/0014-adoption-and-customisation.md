# ADR 0014: One installation per university, customised by configuration and isolated plugins

- Status: Accepted
- Date: 2027-01-02
- Builds on: [ADR 0010](0010-self-contained-installations.md), [ADR 0012](0012-technology-stack-and-replaceable-services.md), [ADR 0013](0013-domain-model-and-record-ownership.md)
- Changes: [ADR 0011](0011-agpl-licence-and-code-reuse.md), whose replacement is being decided in [Choose the commercial licence and revise the code reuse policy](https://github.com/the-aris-club/hocxa-lms/issues/45)

## Context

Universities differ in rules, offices and processes, and want to add features of their own. Platforms that let extensions override internals break on upgrade. Platforms with fully free permissions become impossible to reason about. Node.js has no safe way to confine untrusted code inside the same process.

## Decision

**Installation and licence**

- One installation serves one university, on its own machines and database. There is no multi-tenancy and no hosting by the project.
- The platform is a commercial product with public source. A university needs a yearly licence to run it. Anyone may read the source and propose fixes; vulnerabilities are reported privately.
- A licence key is a signed file checked without a network. After it expires, the installation runs to the end of the current term, then becomes read-only. Sign-in, viewing and full export always work.
- A licensed university may change the core for its own use, without support and without redistributing it.
- Security updates install themselves even when automatic updates are off. They carry no features, back up first, roll back on failure, and wait at most 72 hours for a running exam or registration round. A changed core or an offline machine gets a warning instead. Nothing about usage is sent to the project.

**Configuration**

- Each setting belongs to the office responsible for it: academic rules to Academic Affairs, fee rules to Finance, exam rules to Testing, and identity, language, plugins and integrations to the System administrator.
- Academic rules have three levels: typed rule kinds filled with parameters, a small formula language with exact decimals and no loops or outside access, then plugins. Setting up an installation starts from a preset, as a draft that Academic Affairs reviews and issues.
- Changing a rule or formula makes a new version. It needs a trial run on existing data and a second person's approval.
- Fee rules are versioned separately. Their formulas propose charges and never write to the ledger.
- Processes are fixed, with steps that can be switched and a choice of who receives a request. There is no workflow designer.
- Appearance is limited to name, logo, images, one checked main colour and links, with no custom CSS. Vietnamese and English are always present.
- All settings can be exported as a configuration profile without personal data or secrets.

**Roles**

- Eleven built-in roles come with recommended permissions. A university may switch them on or off, adjust them and add its own. Auditor and Student affairs officer start switched off.
- An adjusted role stays linked to its original. A permission added by an upgrade waits for review.
- These rules cannot be switched off: nobody grants themselves a role or approves their own request; no role joins system administration with grades or tuition; published grades change only through a correction approved by someone else; ledger entries and audit records are never edited; the System administrator role always exists and has at least one active holder.
- The university chooses who publishes course grades: the Instructor (default), or an office that checks what the Instructor submitted.

**Plugins**

- Plugins change behaviour only at extension points the platform publishes. They act through the owning module, never beyond the signed-in person's permissions.
- They run in a separate container, with their own database schema and login and no access to core tables. Their interface is declared blocks in set places, or pages in an isolated frame.
- Official plugins are listed in the administration site. Any other plugin is installed by hand: checked for declared permissions and compatibility, tried in isolation, then approved for that exact version. Passing shows that it works, not that it is safe.
- Plugins never update themselves, and a safe mode switches them all off.
- The SDK is Apache-2.0. Authors own their plugins and choose the licence.

Rejected: a tenant key on every record (no installation has two universities), plugins inside the main process (the limits could not be enforced), free-form scripts for rules (errors would be hard to notice), and a fixed role list (offices divide work too differently).

## Consequences

- Plugin calls are slower and share no transaction with the core. Speed at the registration peak must be measured.
- Plugins in the same container are not isolated from each other.
- A university with a need no extension point covers must ask for one or change the core.
- Extension points and the SDK are experimental until after v1.
- None of this stops a person with direct access to the database or servers.
