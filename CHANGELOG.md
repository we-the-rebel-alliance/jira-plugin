# Changelog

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
