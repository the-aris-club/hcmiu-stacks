# Plugin architecture for self-hosted installations

Research date: 2 January 2027. Planning only. Engineering reading, not legal advice.

**Labels.** [O] observed: read in the linked source. [I] inferred from observed facts. [A] assumed: a design judgement or something not checked. Design recommendations are [I]/[A] unless a source is cited beside them.

**Scope notes**
- The licence section assumes the newest direction: a commercial source-available core, a paid yearly licence, no copied GPL/AGPL code. The repository still records the opposite in docs/adr/0011-agpl-licence-and-code-reuse.md (AGPL, no CLA). That ADR needs superseding; nothing in the repository was changed.
- The earlier questions about an AGPL core, a section 7 exception and charging for official AGPL builds are superseded and were not completed.
- "Plugin" is not yet in the project glossary. "Adapter" already means the connector for a replaceable service or external provider; keep the two words distinct.

## 1. Conclusions

1. **Named extension points only.** No patching, subclassing or importing of core internals. Products that allow those say themselves that upgrades break them (section 2).
2. **Run university backend plugins in a separate plugin-host container**, not inside the API process. It gets its own database login and no core secrets. This contains crashes and limits access; it does not make hostile code safe.
3. **Four contribution kinds:** post-commit events, ordered filters and guards, single-choice providers, and UI slots/pages. Cover data with a plugin-owned PostgreSQL schema plus core-owned custom fields.
4. **Some invariants are not pluggable:** authentication, authorisation, audit, one owner per record, publication of grades, and the append-only tuition ledger.
5. **Approval is bound to the exact content hash and requested access**, as Orca does. New access needs new approval.
6. **UI: declarative components for small slots, sandboxed iframes for full pages.** Native React in the main page is a later, explicitly full-trust option.
7. **Install from a local file with a lockfile, never by downloading at startup.** The core image remains unmodified.
8. **Licence:** SDK, API specification and client under Apache-2.0; the university owns its plugins and picks their licence; expiry stops updates, not the running term. The last point is a recommendation the owner must decide.

## 2. What other platforms show

| Platform | Mechanism [O] | Worked / went wrong | Lesson |
|---|---|---|---|
| Moodle | Typed plugins in fixed directories, including "local" plugins for site customisation ([types](https://github.com/moodle/devdocs/blob/main/docs/apis/plugintypes/index.md)). Hooks API since 4.3, based on PSR-14, replacing some lib.php callbacks; ordered callbacks; administrators see every hook and can override priority or disable a callback in config.php ([hooks](https://github.com/moodle/devdocs/blob/main/docs/apis/core/hooks/index.md)). Manifest has requires, supported, incompatible, dependencies ([version.php](https://github.com/moodle/devdocs/blob/main/docs/apis/commonfiles/version.php/index.md)). | A plugin may ship both the legacy callback and the new hook to span branches. Retrofitting typed hooks needed a migration path ([hooks](https://github.com/moodle/devdocs/blob/main/docs/apis/core/hooks/index.md)). | Typed hook objects from day one, plus an administrator page listing who hooks what. |
| Open edX | Events and filters, defined in separate libraries so plugins need not depend on the large platform repository; both marked "Adopt, Stable" ([extension points](https://github.com/openedx/edx-platform/blob/master/docs/concepts/extension_points.rst)). A filter may halt the process; signatures should be stable and removals deprecated first ([OEP-50](https://github.com/openedx/open-edx-proposals/blob/master/oeps/architectural-decisions/oep-0050-hooks-extension-framework.rst)). Frontend slots support insert, hide, modify, wrap, with "direct" or iframe plugins ([framework](https://github.com/openedx/frontend-plugin-framework)). | The docs say forking a frontend "causes a lot of headache and rework to upgrade" and point to slots instead ([extension points](https://github.com/openedx/edx-platform/blob/master/docs/concepts/extension_points.rst)). | Closest domain precedent. Keep contracts in their own package. |
| WordPress | Actions do something and return nothing; filters change and return a value and should have no side effects ([hooks](https://developer.wordpress.org/plugins/hooks/)). Recovery mode pauses failing extensions for the administrator's session ([5.2 note](https://make.wordpress.org/core/2019/04/16/fatal-error-recovery-mode-in-5-2/)). | A security vendor counted 7,966 new ecosystem vulnerabilities in 2024, 96% in plugins and seven in core ([Patchstack](https://patchstack.com/whitepaper/state-of-wordpress-security-in-2025/); vendor figures). | Plugins are the main attack surface. Separate events from filters; provide safe mode. |
| Discourse | Plugins are cloned into the container definition and the container is rebuilt ([install](https://meta.discourse.org/t/install-plugins-on-a-self-hosted-site/19157)). Authors can pin plugin revisions for older cores ([compatibility](https://meta.discourse.org/t/pinning-plugin-and-theme-versions-for-older-discourse-installs/156971)). | modifyClass "should be a last resort" and "could break at any time" ([modifyClass](https://meta.discourse.org/t/using-modifyclass-to-change-core-behavior/262064)). Safe mode disables only client-side code; server code needs a rebuild ([safe mode](https://meta.discourse.org/t/using-safe-mode-to-troubleshoot-issues-with-themes-and-plugins/53504)). | Safe mode must cover the backend too. |
| Odoo | Modules can extend models "in-place, replacing the previous version" ([ORM](https://www.odoo.com/documentation/18.0/developer/reference/backend/orm.html)) and patch client code ([patching](https://www.odoo.com/documentation/18.0/developer/reference/frontend/patching_code.html)). | Upgrades hit renamed fields and methods, moved XPath targets, and views that are disabled automatically ([upgrade guide](https://www.odoo.com/documentation/18.0/developer/howtos/upgrade_custom_db.html)). | Very flexible, but every internal name becomes an accidental API. Do not copy. |
| Medusa | Plugin packages contain modules, routes, workflow hooks and admin widgets ([plugins](https://docs.medusajs.com/learn/fundamentals/plugins)). Modules cannot access each other's models; links live in separate tables ([isolation](https://docs.medusajs.com/learn/fundamentals/modules/isolation), [links](https://docs.medusajs.com/learn/fundamentals/module-links)). | One handler per workflow hook; a second registration is an error naming both files. Handlers may have a compensation function ([workflow hooks](https://docs.medusajs.com/learn/fundamentals/workflows/workflow-hooks)). | Good data pattern. Explicit conflict errors beat silent "last one wins". |
| Strapi | Plugins, plus extensions that override plugins. | "Any plugin update could break this plugin's extensions"; the admin part can only be extended with patch-package ([extension](https://docs.strapi.io/cms/plugins-development/plugins-extension)). Schema sync drops no-longer-declared tables without warning, and there are no down migrations ([migrations](https://docs.strapi.io/cms/database-migrations)). | Never infer destructive schema changes from a missing plugin. |
| Backstage | Plugins export named extension points from a separate library package; modules use them ([extension points](https://github.com/backstage/backstage/blob/master/docs/backend-system/architecture/05-extension-points.md)). Release stages and a deprecation phase of at least one main-line release, where possible ([versioning](https://github.com/backstage/backstage/blob/master/docs/overview/versioning-policy.md)). | It does not sandbox plugins. Plugins sharing a host or database access must be considered to have full access to each other ([threat model](https://github.com/backstage/backstage/blob/master/docs/overview/threat-model.md)). | Best NestJS-like contract pattern. Database credentials are part of the boundary. |
| Grafana | Backend plugins are subprocesses over gRPC: a panic does not crash the server and plugins see only what they are given ([backend](https://grafana.com/developers/plugin-tools/key-concepts/backend-plugins/)). Unsigned plugins do not load by default; modified signatures are detected ([signatures](https://grafana.com/docs/grafana/latest/administration/plugin-management/plugin-sign/)). | **The frontend sandbox was off by default, never left public preview, is deprecated and is to be removed in 13.4** ([sandbox](https://grafana.com/docs/grafana/latest/administration/plugin-management/plugin-frontend-sandbox/)). One shared React instance meant React 19 removals could break plugins ([React 19](https://grafana.com/blog/react-19-is-coming-to-grafana-what-plugin-developers-need-to-know/)). | Separate the process. Do not build an in-page JavaScript sandbox. Shared React ties plugins to the core's React major. |
| Directus | Filters run before, actions after ([hooks](https://directus.com/docs/guides/extensions/api-extensions/hooks)). Sandboxed extensions declare scopes such as allowed URLs and methods ([sandbox](https://directus.com/docs/guides/extensions/api-extensions/sandbox)). | The documented sandbox scopes are only log, sleep and request. Other extensions run in the server; production guidance is to keep marketplace trust at "sandbox" and deploy extensions through code review ([security](https://directus.com/docs/guides/security/best-practices)). | A tight sandbox is safe but too small for a whole campus feature. |
| Shopify Functions | Wasm functions: JSON in, JSON operations out, run at named targets ([functions](https://shopify.dev/docs/apps/build/functions)). Limits include 256 KiB binary, 10 MiB memory, 11 million instructions for carts up to 200 lines, and no clock or randomness ([limits](https://shopify.dev/docs/api/functions/latest)). | Strong fit for short deterministic decisions; network access is restricted. Stable API versions last at least 12 months ([versioning](https://shopify.dev/docs/api/usage/versioning)). | Make filter contracts plain data, so Wasm can be added later. |
| LTI 1.3 | Remote tools launched through a signed OpenID Connect flow with a client_id and deployment_id ([LTI](https://www.imsglobal.org/spec/lti/v1p3/)). Dynamic Registration keeps the administrator in control of access ([registration](https://www.imsglobal.org/spec/lti-dr/v1p0)). | A launch-and-service contract for learning tools, not a way to change registration or tuition [I]. | Support as a separate integration route, not as the plugin system. |

## 3. opencode and Orca

### 3.1 opencode

Read from the public repository at the dev branch, the npm registry and the bundled docs. The npm package @opencode-ai/plugin was at 1.19.6 ([registry](https://registry.npmjs.org/@opencode-ai/plugin/latest)); version 2 has moved to @opencode/plugin, 2.7.0 in the repository ([package.json](https://github.com/anomalyco/opencode/blob/dev/packages/plugin/package.json)). Both are MIT. All [O]:

- **Shape.** V1: a function returns an object of hooks. Custom tools use a Zod schema; a plugin tool with a built-in's name wins ([V1 docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/v1/content/plugins.mdx)). V2: a definition with a stable id and a setup function; one package can have server, terminal, desktop and typed RPC parts ([build docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/build/plugins/index.mdx)).
- **Loading.** From a plugins directory or from npm/Git names in configuration. V1 order is global config, project config, global directory, project directory. V1 installs npm plugins with Bun at startup ([V1 docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/v1/content/plugins.mdx)). V2 loads cached packages at once and installs missing ones in the background ([V2 docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/plugins.mdx)).
- **Hooks and transforms.** Hooks run in plugin order and later hooks see earlier changes. Transforms are synchronous, repeatable edits replayed in registration order onto a fresh value, so unloading a plugin removes its effect ([server docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/build/plugins/server.mdx)).
- **Errors.** A plugin whose setup fails is recorded as failed and the last working generation is restored if possible. A plugin whose transform throws is disabled, with an error reference. Duplicate ids are an error ([plugin.ts](https://github.com/anomalyco/opencode/blob/dev/packages/core/src/plugin.ts)).
- **Protected built-ins.** Two policy plugins ignore attempts to disable them ([V2 docs](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/plugins.mdx)).
- **Versions.** Exact versions and commits stay pinned; ranges update themselves. V1 plugin code does not run in V2 ([migration](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/build/plugins/migrate-v1.mdx)).
- **Security.** The agent is explicitly not sandboxed; permissions are a UX feature ([SECURITY.md](https://github.com/anomalyco/opencode/blob/dev/SECURITY.md)). That server plugins run in the server process is [I] from the code.

### 3.2 Orca

Orca does have a plugin model. Evidence: read-only "orca plugin ... --help" output on this machine and the public MIT repository [stablyai/orca](https://github.com/stablyai/orca). Nothing was installed, created or changed. Its docs call plugins Alpha ([host API](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-host-api.md)). All [O]:

- **Declared authority**, least first: data, declarative, sandboxed-ui, trusted-worker. A contribution above the declared level fails validation ([manifest](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-manifest.md)).
- **Honest worker warning.** A worker is a separate Node process but has "full access to your computer" ([overview](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/plugins/overview.mdx)).
- **Approval.** The CLI lists the access and requires a fingerprint bound to plugin, version, files and access. An update asking for more leaves the running version in place until approved (CLI help for install and update).
- **Filters and guards.** Hooks run one plugin after another with a 2 s limit. Timeouts and crashes count as "passed" unless the hook declares onError: "deny". "After" hooks are observe-only ([host API](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-host-api.md)).
- **Replacement.** A command may replace only a listed action. Orca's own runs if the plugin fails, and the person sees the replacement before approving and can revert it ([authoring](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md)).
- **Contract.** Host API 1 only grows within the major; breaking changes get a new major beside the old; plugins can ask whether a method exists; an unsupported major is refused. Calls are validated and mutations audited under the plugin's name ([host API](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-host-api.md)).
- **UI.** Desktop panels have a separate session and origin with network denied. In a browser client they load as one sandboxed document with an opaque origin and no connections ([isolated frames](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-isolated-frames.md), [authoring](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md)).
- **Distribution.** Catalog releases pin a commit and content hash ([catalog](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-catalog.md)). A kill list can disable installed copies ([policy](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-listing-policy.md)). Developer commands include create, types, validate, inspect, test, check and dev watch (CLI help).

### 3.3 Adopt, and do not carry over

| Adopt | Does not carry over to a multi-user server with grades and fees [I] |
|---|---|
| A small typed SDK with one definition and a stable id | Loading whatever sits in a user's directory, or configuration chosen per project |
| Setup returns registrations that are removed on unload | Approval by whoever is at the keyboard; here only a System administrator may approve, and it is audited |
| Replayable transforms on fresh values | Hot reload and self-updating version ranges in production |
| Restore the last working version when an update fails | Restoring old code after its database migration has run, unless the migration was compatible |
| Declared authority levels and content-bound approval | Full machine access for a worker |
| Explicit fail-open or fail-closed per hook | Fail-open as the default for eligibility, grades, money or access |
| Additive API within a major; capability detection | A plugin silently overriding a built-in with the same name |
| Policy parts that cannot be switched off | Reading the signed-in person's whole session |
| Scaffold, validate, test and dev commands | A remote kill list, which needs telemetry or an outside connection; offer a downloadable advisory list instead |

## 4. Where plugin code should run

| Option | Strength | Weakness | Use |
|---|---|---|---|
| In the API process | Fast, simple, same transaction | Full access to memory, secrets and the database connection; one crash or blocked event loop affects everyone | Code shipped with the core only |
| **Separate plugin-host container** | Crash and memory separation; own credentials and network; normal Node and npm | Calls cost time; no shared transaction; plugins in one host are not isolated from each other | **Default for university plugins** |
| One container per plugin | Strongest practical separation on Compose | More memory and operations | Optional for third-party or sensitive plugins |
| Wasm | Tight, deterministic limits | Small API; poor fit for pages, data and npm packages | Later, for untrusted decision functions |
| Remote app over the public API and events | Any language; independent upgrades | Cannot take part in a synchronous decision reliably; another service to run | Integrations, reporting, existing systems; LTI for learning tools |

**Node facts [O]**
- node:vm "is not a security mechanism. Do not use it to run untrusted code" ([Node 26.15.1](https://nodejs.org/api/vm.html)).
- The permission model is stable and can restrict files, network, child processes, workers, addons, WASI and FFI. But it "does not protect against malicious code", which can bypass it, and existing file descriptors bypass it ([permissions](https://nodejs.org/api/permissions.html)). Use it only as an extra seat belt.
- isolated-vm is in maintenance mode, needs --no-node-snapshot on Node 20 or later, and leaking one of its objects can give control of the process ([README](https://github.com/laverdet/isolated-vm)). It still releases: 7.0.3 on 12 December 2026 ([npm](https://registry.npmjs.org/isolated-vm)).
- vm2 is maintained again but warns that new bypasses will likely be found and it should not be the only defence ([README](https://github.com/patriksimek/vm2)).
- Extism's JavaScript plugins have no event loop, Node APIs or dynamic imports, and run on QuickJS ([JS PDK](https://github.com/extism/js-pdk)). Existing Node plugins therefore cannot simply move to Wasm [I].

**Container rules [A]:** non-root, read-only filesystem, no Docker socket, memory and CPU limits, internal network only, outgoing hosts through an allowlisting proxy. Hosts cannot be restricted by Node's all-or-nothing network flag as documented in its configuration example ([permissions](https://nodejs.org/api/permissions.html)); enforce them outside the process.

## 5. Extension contract

### 5.1 Kinds

| Kind | Example | Rule |
|---|---|---|
| Event | course grade published, enrollment created | After commit; at least once; observe only. Save it through pg-boss in the same transaction, as ADR 0012 already allows. Plugins must be idempotent |
| Filter | add lines to a proposed charge; adjust a displayed timetable | Ordered, typed, validated after every step; no side effects |
| Guard | extra registration eligibility rule | Returns allow or a reason to refuse; may tighten a rule, never bypass a core refusal |
| Provider | student-number format, tuition calculator, payment provider, document template | Exactly one active per named slot and scope, chosen by the administrator; core default always remains available |
| Contribution | route, page, UI slot, job, permission, setting, report | Namespaced by plugin id |

Academic formulas should mostly be **versioned configuration**, selected at onboarding and edited by staff, not plugin code. A plugin provider is for a rule the configuration cannot express. Record the rule-set version, provider id, plugin version, inputs and result for each official calculation [A].

### 5.2 Decision path

1. Core authorises the person and validates the request.
2. It sends the minimum plain data to ordered filters or guards, with one shared deadline.
3. It validates the answers, opens its transaction, **rechecks capacity, versions and core rules**, then writes.
4. It saves the event in the same transaction.

Do not hold registration locks while waiting for a plugin. If relevant records changed in between, repeat the decision or ask the person to retry. [I]

- Each hook declares its failure behaviour. Guards for registration, money, grades and access default to refuse. Decoration defaults to skip. The platform sets the minimum; a plugin cannot weaken it.
- Order is explicit, visible and adjustable by the administrator. Two providers for one slot is an error until one is chosen.
- After repeated failures, open a circuit breaker and alert. For a required guard, a System administrator must explicitly disable it; the action is audited.
- Load-test the busiest registration hook. No latency figure was measured here.

### 5.3 Never pluggable

- Sign-in verification, role scopes and permission checks.
- Audit records and plugin approval itself.
- Direct writes to records owned by core modules. Plugins call the owner's command, which applies normal checks.
- Editing or deleting tuition ledger entries, published course grades or correction history.
- The core migration runner, licence notices and safe mode.

## 6. Plugin data

PostgreSQL users cannot access objects in schemas they do not own unless granted access ([schemas](https://www.postgresql.org/docs/current/ddl-schemas.html)) [O]. Therefore [I]:

- One schema and one **login role per plugin**. Connect as that role; do not rely on a shared login changing role inside a session. No grants on core tables.
- Separate logins do not protect plugins from each other if one host process holds all credentials. Backstage's threat model makes the same point about shared hosts ([source](https://github.com/backstage/backstage/blob/master/docs/overview/threat-model.md)).
- Read core data through scoped APIs or published, versioned read views. Store core ids without foreign keys into core tables. Avoid cross-schema cascades.
- Offer core-owned **custom fields** for simple extra data, so many requests need no plugin code.
- Plugin migrations are ordered, checksummed, recorded and run by an explicit upgrade step under an advisory lock, not by every process at boot. Back up first.
- Prefer expand, migrate, contract: the previous plugin version must still work after the first step. Otherwise mark rollback as "restore backup required".
- Disabling keeps data. Uninstalling also keeps it by default; deletion is a separate, confirmed action with an export.
- Include plugin schemas in backup, restore, retention and personal-data export. Each plugin declares which personal data it holds.

## 7. Frontend

| Method | Benefit | Cost |
|---|---|---|
| Declarative components | Plugin returns data describing design-system components. No plugin script in the main page; consistent accessibility, themes and translation | Only supported components and actions |
| Sandboxed iframe | Real browser boundary and any framework | Height, focus, navigation, theme and accessibility need a bridge |
| Runtime modules (ESM or module federation) | Native feel, no core rebuild | Runs as the signed-in person; shared library versions become API |
| Build-time composition | Best types and bundling | Every plugin change rebuilds the site; customer builds differ from the official image |

- MDN strongly discourages allow-scripts together with allow-same-origin for same-origin content, because the page can remove its own sandbox ([iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe)) [O]. Use an opaque origin, or a separate plugin origin, and no session cookie.
- The bridge carries typed messages and short-lived, scoped actions. The server checks both the person's permission and the plugin's permission: effective access is the intersection [I].
- Backstage documents module federation and shared singleton dependencies for runtime plugins ([guide](https://backstage.io/docs/frontend-system/building-apps/module-federation)) [O]. The Vite plugin supports Vite 5 to 8 for the cases its README describes ([README](https://github.com/module-federation/vite)) [O]. It is viable, but not isolation.
- **Recommendation:** version 1 has declarative slots and iframe pages. Add native React only if a real plugin cannot be built otherwise, and label it "can act as anyone who opens this page".
- Slot operations: insert, hide and replace a named default. Security notices, official grade status and amounts due must be locked slots. Wrap each slot in an error boundary with the core default as fallback.

## 8. Versions, permissions and recovery

**Compatibility**
- Version the plugin contract separately from the product. Manifest: id, version, contract range, product range, required plugins, permissions, outgoing hosts, hooks, slots, schema version, data categories and licence.
- Within a contract major, only add. Keep the old major beside the new one. Proposed minimum support: 12 months **and** one complete academic year, whichever is longer [A]. Shopify's 12 months is a useful precedent ([source](https://shopify.dev/docs/api/usage/versioning)).
- Moodle ties final deprecation and later removal to its long-term-support cycle ([policy](https://github.com/moodle/devdocs/blob/main/general/development/policies/deprecation/index.md)) [O].
- Mark contracts stable, experimental or internal. Publish a verifier, as JetBrains does for plugin/IDE compatibility ([verifier](https://plugins.jetbrains.com/docs/intellij/verifying-plugin-compatibility.html)) [O].
- Before a core upgrade, a preflight lists incompatible plugins, deprecated calls and pending migrations. It must stop the upgrade before changing data.

**Approval and signatures**
- Show publisher, hash, personal data read, records changed, outgoing hosts, hooks that can refuse an action, replaced providers and UI level.
- Signing proves origin and integrity, not safety. npm makes the same point about provenance ([npm](https://docs.npmjs.com/generating-provenance-statements)) [O].
- Use three states: signed by the project, signed by the university's own key, unsigned development. Production rejects unsigned by default. Verification must work offline; cosign can verify images with a local public key ([cosign](https://docs.sigstore.dev/cosign/verifying/verify/)) [O], though package signing needs a separate design choice.
- Private plugins must never need the project's permission or servers to be signed.

**Recovery**
- Disable one plugin; disable all from the web; start with an environment setting that loads none; and a command that works when the site does not.
- Safe mode covers events, backend hooks, jobs and UI. Show which decisions have returned to the core default. If a required institutional rule is missing, block that operation instead of applying a wrong default.
- Queue events while disabled, with a limit and an explicit replay-or-discard choice.

## 9. Installing with Docker Compose

| Method | For | Against |
|---|---|---|
| **Read-only mounted plugin directory plus lockfile** | No image build; works offline; official images unchanged | Host file permissions and several-machine copies must be managed |
| **Custom plugin-host image** derived from the official host | Immutable, testable, easy rollback, supports native packages | Needs a registry or image transfer and a build step |
| Download at startup | Convenient | Startup depends on the network and may change code; poor for closed networks |

Directus supports both a custom image and a mounted directory ([guide](https://directus.com/docs/self-hosting/including-extensions)); Grafana can install a list at container start ([Docker guide](https://grafana.com/docs/grafana/latest/setup-grafana/installation/docker/)) [O].

Recommend one bundle format for both methods: a prebuilt archive with manifest, server code, frontend assets, migrations, dependency list, licence and checksums. The mounted directory is the simple default; the custom host image is for multi-machine or native-dependency installations. The lockfile records exact versions, hashes and approvals. Run no package install scripts in production. [A]

Suggested commands: validate, inspect, install, approve, enable, disable, migrate, rollback and doctor.

## 10. Commercial source-available licensing

### 10.1 Precedents

| Product | May the customer modify the core? | Plugins and SDK | At expiry |
|---|---|---|---|
| Elastic License 2.0 | Yes; not as a managed service and not around licence keys ([licence](https://www.elastic.co/licensing/elastic-license)) | Stable plugin API works across a major; classic plugins must be rebuilt per version ([plugins](https://www.elastic.co/docs/extend/elasticsearch/creating-stable-plugins)). Ownership terms for plugins were not found | Reverts to Basic; paid features stop; warnings start 30 days before ([expiry](https://www.elastic.co/docs/deploy-manage/license/manage-your-license-in-self-managed-cluster)) |
| BUSL 1.1 | Copy, modify, redistribute and non-production use; production depends on the additional grant or a commercial licence. Each version converts to a GPL-compatible licence by its fourth anniversary ([text](https://mariadb.com/bsl11/)) | No plugin-specific term in the text | No yearly expiry mechanism; a commercial agreement would define it [I] |
| Grafana | Core is AGPL-3.0-only, with several SDK-type packages Apache-2.0 ([licensing](https://github.com/grafana/grafana/blob/main/LICENSING.md)); Enterprise is commercial | Private signing is free for one's own instance. Catalog plugins need a listed licence; Marketplace plugins may be proprietary under the partner's terms ([policy](https://grafana.com/legal/plugins/)) | Most of Grafana keeps working; some paid functions stop or become limited; Enterprise plugins "might stop working" ([expiry](https://grafana.com/docs/grafana/latest/administration/enterprise-licensing/)) |
| Odoo Enterprise / OPL | Yes, during a valid subscription; no publishing or selling copies | Developers choose a module licence compatible with Odoo's, including LGPL, MIT or similar proprietary ([licences](https://www.odoo.com/documentation/18.0/legal/licenses.html)). Customer-developed modules are "Extra Modules"; paid cover is needed for Odoo to upgrade them | Right to use ends immediately and the customer must stop using Enterprise ([agreement](https://www.odoo.com/documentation/18.0/legal/terms/enterprise.html)). The product shows a 30-day countdown, then an expired message ([on-premise](https://www.odoo.com/documentation/18.0/administration/on_premise.html)) |
| Atlassian | Generally no. Where source is supplied for self-managed software, internal modifications are allowed, kept confidential, unsupported, and source is destroyed at the end ([customer agreement 2.2, 5.1](https://www.atlassian.com/legal/atlassian-customer-agreement)) | "You own all intellectual property" in your Marketplace Apps ([developer terms](https://developer.atlassian.com/platform/marketplace/atlassian-developer-terms/)) | Use must cease (agreement 12.4). The Data Center page says apps and subscriptions ending at its end-of-life become read-only ([Data Center](https://www.atlassian.com/licensing/data-center)) |
| JetBrains | Core terms not reviewed | Official plugin template is Apache-2.0 ([template](https://github.com/JetBrains/intellij-platform-plugin-template/blob/main/LICENSE)). The developer agreement could not be read, so ownership is unverified | After 12 continuous months, a perpetual fallback licence for the version available when that period began, including its minor releases; some paid plugins also offer it ([fallback](https://sales.jetbrains.com/hc/en-gb/articles/207240845-What-is-a-perpetual-fallback-license-and-how-do-I-use-one)) |
| Directus | Yes, except competing use or defeating licence keys; each version also becomes GPL-3.0 after four years ([MSCL-1.0-GPL](https://github.com/directus/directus/blob/main/license)). Some Directus docs still say BSL | Extension SDK is MIT ([SDK licence](https://github.com/directus/directus/blob/main/packages/extensions-sdk/license)) | Behaviour at key expiry was not found |
| n8n | Yes, for internal business, non-commercial or personal use. Enterprise files need a valid licence in production, and n8n retains rights in modifications to them ([SUL](https://github.com/n8n-io/n8n/blob/master/LICENSE.md), [Enterprise](https://github.com/n8n-io/n8n/blob/master/LICENSE_EE.md)) | Starter is MIT; verified community nodes must be MIT ([starter](https://github.com/n8n-io/n8n-nodes-starter/blob/master/LICENSE.md), [rules](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines)). Community nodes have full machine access ([risks](https://docs.n8n.io/integrations/community-nodes/risks)) | Behaviour at expiry was not found |

**Pattern [I]:** a permissive SDK, author-owned add-ons, and a separate promise about whose job upgrades are. Runtime expiry varies from "stop using it" to a permanent fallback.

### 10.2 Recommended terms to put to counsel

- **SDK, API specification, client, examples and test kit:** Apache-2.0, with no core code inside. This lets plugins stay private or be published.
- **Plugin ownership:** state that the university, or whoever it contracts, owns its original plugin code and may license it freely. Use of the SDK transfers nothing. Core code copied into a plugin remains under the core licence.
- **Sharing:** allow universities to exchange plugins without a fee to the project. Any catalog may set its own quality rules.
- **Core changes:** allow reading, debugging and internal modification, with no redistribution, and mark modified installations as outside standard support. Alternatively forbid modification. The first gives universities an escape route; the second gives simpler support and licence control. It is still better to add an extension point than maintain a patch.
- **Plugin support:** the contract is supported; the university supports its code. Offer paid plugin upgrades separately.
- **Name:** call it source-available or commercial. The Open Source Definition forbids limits on fields of use ([OSI](https://opensource.org/osd)) [O]; n8n likewise does not call itself open source ([FAQ](https://docs.n8n.io/n8n-community-license)) [O].

### 10.3 Expiry

There are two separate questions: whether the contract gives a right to continue, and what the software does.

| Choice | Effect |
|---|---|
| Hard stop | Strongest payment pressure; unacceptable risk during registration, exams or grade publication |
| Read-only after grace | Preserves records, but can still stop a teaching term |
| **Continue the last entitled version** | Safest for students; updates, support and new official packages stop. Needs a contractual continued-use right |
| Perpetual fallback after a paid year | Clear and easy to explain; the customer may stop paying and run old software |

**Recommendation [A]:** warn System administrators at 90, 30 and 7 days; then stop updates and support, while the installed version and university-written plugins continue. If the owner requires the right to use to end, grant at least the rest of the current academic year plus an export period, then make changes progressively read-only. Never disable sign-in for records staff, export, backup, audit or statutory student access.

- Licence checks use an offline signed file. No telemetry or online activation, consistent with ADR 0010.
- A clock error, damaged file or unreachable server must not stop service.
- Do not place licence checks in plugin calls or the SDK. Plugin data remains readable and exportable after expiry.
- Decide whether critical security fixes remain available after expiry. Running student systems on known-vulnerable versions is a safety problem, not only a commercial one.
- Source-available code can be altered to remove checks. Contract terms, not the technical check, are the real control [I].

### 10.4 Contributor and third-party code

- The DCO certifies a contribution under the **open source licence indicated in the file** ([DCO 1.1](https://developercertificate.org/)) [O]. It is a poor fit for commercial licensing by itself. Use a contributor licence agreement or assignment reviewed by counsel; n8n asks every contributor for a CLA, which lets it change licence ([FAQ](https://docs.n8n.io/n8n-community-license)) [O].
- The project can license code it owns. Confirm rights in existing and AI-assisted contributions before the change.
- FSF's view is that dynamically linked plugins that share calls and data form one combined program, while separate processes may or may not, depending on how intimately they communicate ([FAQ](https://www.gnu.org/licenses/gpl-faq.html#GPLPlugins)) [O]. It says combining a GPL plugin with a nonfree main program violates the GPL without an exception ([FAQ](https://www.gnu.org/licenses/gpl-faq.html#GPLPluginsInNF)) [O]. The FAQ was read from an archived copy of 24 December 2026 because the live site timed out.
- A university's purely internal copies are not "distribution" in FSF's view ([FAQ](https://www.gnu.org/licenses/gpl-faq.html#InternalDistribution)) [O]. Sharing that plugin, or the project shipping it, changes the question. AGPL also has a network-source duty for modified versions ([section 13](https://www.gnu.org/licenses/agpl-3.0.txt)) [O].
- Therefore: no GPL/AGPL plugins in official bundles; show the declared licence at install; warn on GPL/AGPL; do not claim that a container boundary automatically solves it.

## 11. Delivery order

1. Write the contract and invariants; choose three real pilots: one registration guard, one tuition or document provider, one page with its own data.
2. Build SDK types, manifest validator, plugin host, events and guards.
3. Add schemas, migrations, approval, lockfile and safe mode.
4. Add declarative slots and iframe pages.
5. Prove survival: upgrade a test installation across two contract minors with all three pilots, then restore from backup.
6. Consider native React, Wasm or a public catalog only after a concrete need.

**Acceptance tests:** kill the host during registration; make every hook time out; exceed memory; revoke access; change a bundle after approval; attempt a core-table read; upgrade with an incompatible plugin; start in safe mode; let a licence expire mid-term; restore a database containing plugin data.

## 12. Open decisions and uncertainties

**Owner or counsel**
- What exactly ends when the yearly licence ends.
- Whether universities may modify the core internally and share plugins.
- CLA or assignment, and rights in existing contributions.
- Vietnamese law on source-available contracts, software modification, continued access to student records and public procurement: not researched.

**Technical, not verified**
- Plugin-host latency at registration peak, and memory on the smallest supported machine.
- Exact Prisma arrangement for plugin schemas; plugins may use plain SQL or their own client instead.
- Accessibility and mobile behaviour of iframe pages.
- Which extension points universities need. The list above comes from the domain model and precedents, not interviews.

**Evidence gaps**
- JetBrains' developer agreement, n8n's and Directus's expiry behaviour, and Elastic's plugin ownership terms.
- Orca and opencode change quickly; links point to moving branches. On 2 January 2027 their heads were dd1583da and c90b530e respectively.
- Odoo evidence is from the version 18 documentation although newer versions exist; its agreement page is dated 24 September 2026.
