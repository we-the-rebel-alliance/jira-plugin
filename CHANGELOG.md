# Changelog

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
