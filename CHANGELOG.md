# Changelog

## [0.0.12] - 2026-12-30

- Aligns `README.md` to the canonical ten-section layout with `## Capabilities` and `## Errors` generated from the manifest, replacing `## Reference`, and pins the install example to `#v0.0.12`.
- Removes stale beta and permission wording across the README, docs and skills; documents `v0.8.3` allow-by-default permissions under `options.access: "all"` consistently.
- Updates both skills to cover all six sources (`jira.activity`, `jira.issues`, `jira.sprints`, `jira.boards`, `jira.versions` and `jira.filters`) and all thirteen actions, including `jira.comment-update`, `jira.issue-assign`, `jira.sprint-update`, `jira.version-create` and `jira.revoke`.
- Pins `reusable-plugin-ci.yml` to commit `b05dc2ef3d171ecce412b4bae157f82f879744ac` and keeps `reusable-plugin-release.yml` at commit `676c58ee37ae4d3661ffca68150f37bfe84adabc`.

## [0.0.11] - 2026-12-30

- Updates `@we-the-rebel-alliance/plugin-contract` to `v0.8.3` (`cccf84a31421717b335bde9f7d06bf86e5a863ec`) and rebuilds the bundle and generated docs.
- Adopts allow-by-default permissions under `options.access: "all"`: declared methods and pass-through tools run without forcing prompts, `ask-changes` asks for mutating calls, `read-only` denies them, and explicit user OpenCode rules, operator policies and manifest `effect: "deny"` still apply. Removes the stale `effect: "ask"` declarations and the per-call forced classification.
- Expands the snapshot sources with `jira.boards` and `jira.versions` (contract `table`) and `jira.filters` (contract `list`), backed by `boards_read`, `versions_read` and `filters_read` and the declared Jira MCP read tools.
- Expands the preview-then-commit typed actions with `jira.comment-update`, `jira.issue-assign`, `jira.sprint-update` (create, addIssues, start, update, close) and `jira.version-create`, each backed by a declared Jira MCP write tool with real handlers, schemas, event bindings, tests and conformance fixture entries.
- Updates the access documentation, skills and reference pages for the new permission model and capability counts.

## 0.0.10 (2026-12-28)

- Updates `@we-the-rebel-alliance/plugin-contract` to `v0.8.1` (`ac7885054679c116c4df5633dfd6a258063fd324`) and rebuilds the bundle.
- Limits what an added account may set via `capabilities.accounts.dynamicProfile`; site selection stays in static configuration (`options.accounts.<alias>.site`).

## 0.0.0-beta.8 (2026-12-28)

- Updates `@we-the-rebel-alliance/plugin-contract` to `v0.0.0-beta.8` (`e8a2dbce6b531a683e8015b1d7c0f1b91029b831`) and rebuilds the bundle while keeping the single-entry awake plugin and pinned Atlassian OAuth scopes unchanged.
- Persists per-alias owner metadata under `$XDG_STATE_HOME/jira/owners/` (`0700` directory, `0600` files, atomic writes, `O_NOFOLLOW`, no secrets) so `status` reports the learned owner after a restart without calling Atlassian; clears entries on `needs_auth`, `needs_sign_in` or dynamic removal while preserving them across transient outages.
- Marks cursor-tracked `events_list` `failed[]` entries with `kept: true` and sets `more` only for unread pagination on readable sites, preserving each failed site's position in the cursor so the next poll retries it.

## 0.0.0-beta.7

- Updates `@we-the-rebel-alliance/plugin-contract` to `v0.0.0-beta.5` (runtime account guard and tool prompting updates) and rebuilds the bundle.

## [0.0.0-beta.6] - 2026-12-27

- **Contract:** moves to `plugin-contract` v0.0.0-beta.4, commit `df67af905f984eb7d88ec2eae63bedfa25e61bc2`.
- **OAuth client options:** adds `options.oauth` (`redirectUri` and optional `clientId`), validates it through `oauthClientOptions`, and merges `redirect_uri` from `openCodeOAuthConfig` with the pinned Atlassian scopes. Any supplied `clientId` is accepted and ignored so Atlassian MCP always uses dynamic client registration. Client secrets and fixed callback ports are refused.
- **Quiet skills until connected:** gates `jira` and `jira-write` skill registration with `createQuietSurface` and `hasConnectedAccount`, updating on account state changes and disposing on teardown.
- **Dynamic accounts:** manages runtime accounts with `createDynamicAccountsManager` under `ctx.storage` key `accounts.dynamic.v1`, passes live `getAccounts` to `register`, refreshes dynamic server names and site profiles without a restart, keeps `owner.id` and bound cursors intact, and exposes `accounts_add` and `accounts_remove` on the primary `jira` RPC door using strict contract schemas.
- **Rate-limit metadata:** returns `RegisterError` refusals with `retryAfterSec` preserved through `refusal` for both in-process callers and RPC `failed` errors.
- **Owner cache lifecycle:** clears the cached in-memory owner for an alias when it leaves `ready` or is removed dynamically.

## 0.0.0-beta.5 (2026-12-27)

- **Issue transition prompt field:** `jira.issue-transition` declares `promptField: "status"` on its `issue` event
  binding, so typing a destination status on a card fills `status` and calls `transitionJiraIssue` with
  `targetStatus.name` while keeping `transition` as an optional alternative.
- **Action documentation:** updates `docs/capabilities.md` and `docs/automations.md` to name all six actions that declare
  `appliesTo` (`jira.comment`, `jira.issue-update`, `jira.issue-transition`, `jira.worklog-add`, `jira.issue-watch`,
  `jira.issue-delete`), documents each action's event binding and `promptField`, gives one sentence why each of
  `jira.issue-create`, `jira.issue-link` and `jira.revoke` fits no event, notes why `jira.issue-watch` keeps
  `reversible: false` and `effect: "ask"`, explains why no standalone assign-only action is added, and keeps
  the availability notes for `jira.issue-delete` and `jira.revoke`.
- **Tests:** adds unit assertions for the `appliesTo.events` bindings and for previewing and committing
  `jira.issue-transition` with `status`.

## 0.0.0-beta.4 (2026-12-27)

- **Idle cursor watermark:** `events_list` advances each exhausted site's cursor watermark to the settled end time
  (`now - 5m`) when no event is held back by a page cap or another site's boundary, preventing idle polls from widening
  the JQL `updated >= "-<n>m"` window indefinitely. A `since` inside the settle lag never moves the cursor backwards,
  and an event on the exact settled millisecond keeps its id.
- **Rate-limit handling:** `429` and `Retry-After` responses (seconds, HTTP-dates, ISO-8601 date-times, multiline
  messages and structured fields) map to `SourceError` with `code: "RATE_LIMITED"` and whole-second `retryAfterSec`.
  Site-level rate limits forward `retryAfterSec` over RPC in `events_list` `failed[]` while other sites still list.
  Top-level refusals keep `retryAfterSec` for in-process callers and state the wait in `next`; `plugin-contract`
  v0.0.0-beta.3 does not yet carry top-level `retryAfterSec` over RPC.
- **90-day backfill tests:** keeps the 24-hour default when neither `cursor` nor `since` is passed, and adds tests
  proving explicit 90-day `since` windows paginate across multiple pages and restarts without duplicates or gaps.

## 0.0.0-beta.3 (2026-12-27)

- **Contract:** moves to `plugin-contract` v0.0.0-beta.3, commit `adf52f959f68bab604d8a28c457f7d60a1517986`.
- Pass-through MCP tools `uploadAttachmentToJiraIssue` and `createJiraIssueRemoteIssueLink` ask every time, even when
  a saved rule allows the plugin. `docs/reference/security.md` and `docs/configuration.md` name both tools.

## 0.0.0-beta.2 (2026-12-27)
- **Sign-in instructions:** name `/mcps` with the server name (`jira` or `jira-<alias>`) and `opencode mcp auth <server>`.
- **Connecting status:** `status` reports a server that is still connecting as `error` with reason `the server is still connecting` and next step `Ask again in a few seconds.`, and emits no account event for it.

## 0.0.0-beta.1 (2026-12-27)

- **Contract:** moves to `plugin-contract` v0.0.0-beta.2, commit `e6eb2d0715665d27fbe5f921171c5de224d2c3bd`.
- **Storage of previews:** the content of a preview is deleted from the local file when its commit ends, or at the next
  preview or start after its 15 minutes if nobody commits it. The answer of a successful commit stays for at least seven
  days, so a repeated commit gets the same answer and nothing runs twice.

## 0.0.0-beta (2026-12-27)

- **Contract:** moves to `plugin-contract` v0.0.0-beta.1, commit `db6f0b6c3d407022e0ec8527df9063589a33fc10`.
- **Host baseline:** bump the supported OpenCode host from `2.6.6` to `2.6.7`.
- **Manifest v2:** set version `0.0.0-beta`, capabilities manifest `version: 2`, exact OpenCode `2.6.7` host with
  `tested` empty pending stock binary proof, and exact `2.6.7` host package pins. Move every action to combined
  `effects` and explicit `reversible` (with no unsupported undo claim), classify `jira.activity` as `work`, and drop
  the unsupported `bus` signal from pull-only `jira.sprints`.
- **Jira-only and site boundaries:** ignore resources for another Atlassian product or without Jira evidence, and check
  each snapshot's configured site against `getAccessibleAtlassianResources` before reading. `sprints_read` now asserts
  that operation beside its two board reads.
- **Action integrity:** a commit refuses `PLAN_INVALID` when a stored plan's call, target or input changed after its
  preview, including a changed project, and a declined transition reports once without emitting `changed`.
- **Revocation and raw writes:** add the `jira.revoke` preview and commit that always refuse with `UNAVAILABLE` because
  OpenCode 2.6.6 owns the connection and exposes no plugin credential revocation. For the eight action-backed vendor
  tools, the vendor's own tool asks every time; the action shows more before you decide. Other non-read pass-through
  tools follow their class and access rule (attachment upload is `write` and attachment download is `export`).
- **Action previews:** every typed action names the work item first (or the project and summary for a new item), and
  `plan_issue_delete` includes the item's title when it can read it.
- **Cursor and account binding:** bind every `events_list` cursor to the alias, exact signed-in Atlassian account id
  and site profile scope, and map a nested host permission denial in a typed commit to `PERMISSION_DENIED` without a
  `changed` nudge.
- **Tool descriptions:** trim every tool description to one line of at most 300 characters and the plugin summary to at
  most 400 characters, naming exact inputs and Jira-only boundaries.
- **Skills and docs:** add explicit Jira-only refusal guidance, update action scope and project-change guidance, and
  refresh version, host, schema and release docs for `0.0.0-beta`. The `plugin-contract` dependency is pinned at
  `v0.0.0-beta` commit `06404083bb6a9f201e05c95410afefcbee0ca570` in git.

## 0.0.9 (2026-12-21)

- Add the `jira.issues` and `jira.sprints` snapshot sources: the work items assigned to the signed-in person, and
  every visible board's sprints, each as the contract's `table` output in a snapshot envelope that stops at the byte
  ceiling with `truncated: true`.
- Add eight typed Jira actions over the existing Atlassian MCP provider: comment, issue create, issue update, issue
  transition, worklog add, issue link, issue watch and issue delete. A preview writes nothing and calls the provider
  not at all; a commit rebuilds the call from the plan's checked input and emits `changed` for each source it
  declares.
- Give `jira.activity` the `bus` signal, so an app re-reads it after a commit.
- Make `probe` echo any of the plugin's own source names and refuse another.

## 0.0.8 (2026-12-20)

- Export `presentation.v1.json` and the SVG and PNG icons for neutral and branded hosts.
- Pin `plugin-contract` `v0.10.0`, commit `2b82d278d07186852382fba26b51f974f3529466`.
- Check the connection metadata and exported artwork in the packed plugin.

## 0.0.7 (2026-12-19)

- **OpenCode 2.6.4 and contract pin (`v0.9.0`):** upgrades `@opencode/plugin` and `@opencode/sdk` to `2.6.4`, sets `host.opencode` to `>=2.5.1 <2.7.0` (`tested: ["2.6.4", "2.5.1"]`), and pins `@we-the-rebel-alliance/plugin-contract` (`plugin-contract` v0.9.0) at commit `d4a0d0db5b48e06d883555ab9fb39ba94e6c692a` over `git+https://`.

## 0.0.6 (2026-12-14)

- **Tested host:** the tested OpenCode release moves to 2.5.1. `@opencode/client`, `@opencode/plugin` and
  `@opencode/sdk` are `2.5.1`, and the manifest's tested list is `["2.5.1"]`. The supported range is
  `>=2.4.5 <2.6.0`, so a 2.5.1 host is tested and the releases from 2.4.5 to 2.5.0 stay in range but untested. The
  host, conformance and pack tests run on 2.5.1.
- **Contract pin:** `plugin-contract` moves to `v0.6.0`, commit `b3af392c48abf670a85706b13230af0db119d63e`, over
  `git+https://`, passing `{ telemetry: { version } }` to `register(...)`. `dist/index.js`, `NOTICE`, the conformance
  fixture and the generated docs are rebuilt from it.
- **Trace context:** the `status` handler passes `call.traceparent` and `call.tracestate` to the account recorder, so
  an account event a status change writes carries the call's trace. The command view writes the same events without a
  trace, because no call reaches it.
- **Repository standard:** the repository applies Decision 0058. The README carries the managed header, `AGENTS.md`
  carries the organisation baseline, the licence names the organisation, `ci.yml` calls `reusable-plugin-ci.yml` and
  `reusable-repository-check.yml` at `master`, and `release.yml` pins the reviewed release workflow commit.
- **Version:** prepared as `0.0.6`, with `package.json`, `package-lock.json`, the bundle, the conformance fixture and
  the install pins moved together.

## [0.0.5] - 2026-12-08

- **Tested host:** the tested OpenCode release moves to 2.4.5. `@opencode/client`, `@opencode/plugin` and
  `@opencode/sdk` are `2.4.5`, and the manifest's tested list is `["2.4.5"]`. The supported range stays
  `>=2.4.1 <2.5.0`, so a 2.4.5 host is tested and 2.4.2 to 2.4.4 stay in range but untested. The host, conformance and
  pack tests run on 2.4.5.
- **Contract pin:** `plugin-contract` moves to `v0.4.3`, commit `a1c2ddc6f4337d061285081cb70a884ce8891f90`, over
  `git+https://`. `dist/index.js`, `NOTICE`, the conformance fixture and the generated docs are rebuilt from it.
- **Reusable workflows:** `ci.yml`, `docs.yml` and `release.yml` call the organisation's workflows at the reviewed
  `.github` commit `9845d9676dc7424f09171cec82ebefa97e77b88a`, whose install smoke test runs OpenCode 2.4.5 and whose
  jobs trust the runner's CA bundle. `ci.yml` sets `NODE_EXTRA_CA_CERTS` for its own `pack` and `brand` jobs.
- **Version:** prepared as `0.0.5`, with `package.json`, `package-lock.json`, the bundle, the conformance fixture and
  the install pins moved together.

## [0.0.4] - 2026-12-07

The first release above the `v0.0.0` wave: the plugin keeps the wave's layout and ships it as `0.0.4`.

- **Reusable release:** a `v*` tag calls `reusable-plugin-release.yml` at the reviewed commit, with the public runner
  and `contents: write` on the job. It packs the committed `dist/`, writes bare-filename `SHA256SUMS`, checks it with
  `sha256sum -c SHA256SUMS` in the download folder, and creates a non-draft GitHub Release. Nothing publishes to npm.
- **Reusable CI:** `ci.yml` calls `reusable-plugin-ci.yml` for the code gate and keeps the `pack` and `brand` jobs
  beside it; the required `ci` check needs all four, and `docs` builds the site strictly and proves its faces.
- **Docs typefaces:** every code block, inline code span, key, JSON or log snippet and API example is set in
  self-hosted OpenMono 1.001, and normal text in self-hosted Inter 4.1. The MkDocs theme's font loader is off, so the
  site asks no other host for a font. Each face is pinned by SHA-256 beside its OFL licence.
- **Brand-neutral text:** the repository-style test reads the contract's deny list instead of copying app names, and
  the forbidden allowlist holds no exception. The brand guard runs over the source, docs, skills, tests, scripts and
  changelog, in file names as well as text, and its self-test proves it refuses planted names.
- **Contract pin:** `plugin-contract` moves to `v0.4.1`, commit `ae5b758c92cc6652d8738ce130b766026cfbbabd`, over
  `git+https://`, with `dist/index.js` rebuilt from it. The plugin declares no action, so its manifest is unchanged.
- **Version:** prepared as `0.0.4`, the next `0.0.1` increment above the `v0.0.3` tag, with `package.json`,
  `package-lock.json`, the bundle, the conformance fixture and the install pins moved together.

## 0.0.0 (2026-12-06)

The plugins wave release: the version resets to 0.0.0, and the releases before it are kept below.

- **Docs typefaces:** every code block, inline code span, key, JSON or log snippet and API example is set in
  self-hosted OpenMono 1.001, and normal text in self-hosted Inter 4.1. The MkDocs theme's font loader is off, so the
  site asks no other host for a font. Each face is pinned by SHA-256 beside its OFL licence.
- **Brand-neutral text:** the repository-style test reads the contract's deny list instead of copying app names, and
  the forbidden allowlist holds no exception. A brand guard runs in CI over the source, docs, skills, tests, scripts
  and changelog, in file names as well as text, and its self-test proves it refuses planted names.
- **CI:** a `docs` job builds the site strictly and proves its faces, and a `brand` job runs the brand guard; the
  required `ci` check needs both. `.github/actionlint.yaml` names every runner label.
- **Release:** the reusable release workflow writes bare-filename `SHA256SUMS`, and nothing publishes to npm.
- **Contract pin:** `plugin-contract` moves to `v0.4.1`, commit `ae5b758c92cc6652d8738ce130b766026cfbbabd`, over
  `git+https://`, with `dist/index.js` rebuilt from it. The plugin declares no action, so its manifest is unchanged.

## 0.0.4 (2026-12-02)

- Adopted the organisation's reusable CI, release and docs workflows. The required `ci` check aggregates the reusable
  plugin CI and the pack test, which the reusable does not run.
- `package-lock.json` resolves plugin-contract over HTTPS, so a checkout needs no SSH key, and the workflows no longer
  configure a URL rewrite.
- Removed the copied organisation defaults (the issue forms, the pull request template and `SECURITY.md`); the
  organisation repository holds them once.
- Shortened the package description to 120 characters, marked the package private, and pointed the `AGENTS.md` links at
  the standard and the contract under `docs/reference/`.
- This release moves past the existing `v0.0.3` tag.

## 0.0.2 (2026-12-01)

- Adopted plugin-contract v0.1.1: an account that changes state writes its `account.signed_in`,
  `account.signed_out` or `account.needs_sign_in` event, and an unchanged status writes none.
- The release's `SHA256SUMS` names each file by its bare name, so `sha256sum -c SHA256SUMS` passes in the folder a
  person downloads.
- Resolved `cross-spawn` to 7.1.2, past GHSA-ghv9-86vm-4v8m, a command injection when a batch file is spawned on
  Windows.

## 0.0.1 (2026-12-01)

- `NOTICE` names every package bundled into `dist/index.js`, including the ones the contract inlines, so the release
  tarball carries each licence.

## 0.0.0 (2026-11-25)

The plugin is ready for `v0.0.0`: the greenfield rebuild onto plugin-contract v0.

- Two or more Jira accounts at once, one vendor MCP server per alias (`jira`, `jira-<alias>`), each with its own
  sign-in; an optional `site` cloud id narrows `events_list`.
- `events_list` lists the work items that changed for the signed-in person, oldest first, with a cursor bound to the
  plugin, the source and the alias.
- `probe` names the signed-in owner; `status` reports the plugin, the host range, every alias and the next step.
- Atlassian's 55 Jira MCP tools are declared in `methods` with their contract classes and passed through unchanged.
- Generated access rules from the contract's `access` module; the `account` bus event on a server state change.
- The pinned six-scope sign-in; adoption of a person's own server entry at the same address, and a clean refusal of any
  other.
- Docs, skills and `AGENTS.md` written fresh; conformance recorded for two synthetic aliases; host and pack tests.
- Skills (`jira`, `jira-write`) are registered at setup with `ctx.skill.transform` and listed by the real 2.4.1 host; a real-host test proves both ids and the `/jira` command.
