# Contributing

This repository is a plugin on
[plugin-contract](https://github.com/we-the-rebel-alliance/plugin-contract) v0, pinned at tag `v0.0.0-beta.5`, commit
`3081bcae078bbaa07cdee097e6dc96427004bce5`, and follows
[the plugin standard](https://github.com/we-the-rebel-alliance/plugin-contract/blob/master/docs/reference/plugin-standard.md).
Read the standard and `AGENTS.md` before changing anything; where this file is silent, they decide.

## Setup

```sh
npm ci
npm run check
```

There are no runtime dependencies: everything the plugin uses is bundled into `dist/index.js`, except
`@opencode/plugin` and Node built-ins, which the host provides.

## What the checks run

| Command | Checks |
|---|---|
| `npm run lint` | Biome over the repository |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run bundle` | esbuild to `dist/index.js`; `dist/` is committed, so regenerate it and commit the change |
| `npx plugin-kit docs --check` | the generated doc sections match the manifest |
| `npm test` | the presentation check, unit tests, conformance (compares `fixtures/conformance.json`) and host tests on the committed bundle |
| `npx plugin-kit check` | conformance T0 and T1 on the real 2.6.7 host, the doc file set, forbidden patterns, no bundled kit |
| `npm run test:pack` | packs the tarball, asserts its file set, checks its imports, installs it with an isolated HOME and loads it |
| `.venv/bin/mkdocs build --strict` | the docs site, with the pinned `docs/requirements.txt`; CI's `docs` job runs the same command |

`npm run check` runs every check above except the MkDocs build. The host-binding checks run one repository at a time on
a shared machine.

## The docs site

`mkdocs.yml` and `docs/` are the documentation site; `.github/workflows/docs.yml` publishes it to GitHub Pages on a push
to `master`. To build it as CI does:

```sh
python3 -m venv .venv && .venv/bin/pip install -r docs/requirements.txt
.venv/bin/mkdocs build --strict
```

The generated sections in `docs/capabilities.md`, `docs/configuration.md`, `docs/accounts.md`, `docs/automations.md` and
the README are the kit's, not yours: change the manifest and run `npx plugin-kit docs`. A new page needs its entry in
`mkdocs.yml` `nav`, or the site leaves it out.

## Changing the manifest

`capabilities` in `package.json` is the source of truth. A new vendor tool is an `mcp:<tool>` row with its class and
`accounts: "none"`; a new method of the plugin's own needs a handler in `src/handlers/` and a test. After a manifest
change run `npx plugin-kit docs` and commit the generated sections; do not edit them by hand.

## The conformance fixture

`fixtures/conformance.json` is computed by `test/conformance/conformance.test.ts` from the handlers over a fake
Atlassian boundary for two synthetic aliases. It contains no real account and no secret. To rewrite it:

```sh
RECORD=1 npm test
```

Every other run compares the file and fails on a difference; nothing rewrites it by accident. Review the diff before
committing: a changed page shape or status answer is a behaviour change.

## Commits and pull requests

- Conventional commits, small and honest.
- A pull request says what changed, why, the spec section it follows, and the exact commands and counts it ran.
- `dist/` is committed and regenerated with `npm run bundle`; never edit it by hand. Never commit `node_modules/`, a tarball or a secret.

## Releases

Releases are prepared on `master` and published by an annotated tag `v<version>` on a green commit of `master`, which
starts `.github/workflows/release.yml` and attaches the `npm pack` tarball (`*.tgz`), `conformance.json` and
`SHA256SUMS` to the GitHub Release. Nothing is published to npm. `v0.0.0-beta.7` is a beta release for OpenCode 2.6.7.
