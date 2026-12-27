# Testing

## Set up

```sh
npm ci
```

There are no runtime dependencies: everything the plugin uses is bundled into `dist/index.js`, except `@opencode/plugin`
and Node's built-ins, which the host provides. `npm ci` installs the development tooling only.

## The one command

```sh
npm run check
```

It runs, in this order:

| Step | What it holds |
|---|---|
| `npm run lint` | Biome over the repository |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run bundle` | esbuild to `dist/index.js` |
| `git diff --exit-code dist/` | the committed bundle is the one the sources build |
| `npx plugin-kit docs --check` | the generated doc sections match the manifest |
| `npm test` | the presentation check plus unit, conformance and host tests |
| `npx plugin-kit check` | conformance T0 and T1 on the real 2.6.7 host, the doc file set, the forbidden patterns, no bundled kit |
| `npm run test:pack` | the tarball's file set, an install with an isolated `HOME`, and a load |

`dist/` is committed: after a source change, run `npm run bundle` and commit the regenerated file, never an edit by
hand.

## The suites

### Unit

`test/unit` covers the handlers, the provider's parsing, the status answer, the skills, the NOTICE and the docs. The
docs test compares the access table in `docs/configuration.md` with the contract's own `effectFor` for every class and
level, so a change to the contract fails against the page rather than the other way round. `repository-style.test.ts`
holds the README's sections, the site and its `docs` job, and the rule that no legacy word reaches the prose.
`fonts.test.ts` pins the self-hosted OpenMono and Inter faces, their licences, and the theme's font loader off.
`brand.test.ts` runs `scripts/brand-guard.mjs` on the tree and proves it fails on a temporary brand word.
`dependencies.test.ts` holds every copy of `cross-spawn` in `package-lock.json` at 7.1.2 or later, past
GHSA-ghv9-86vm-4v8m: `@opencode/util` declares 7.1.2, so the lockfile resolves every copy at the floor.
It also holds the direct dependencies to this repository's list, so a package arrives only with a reason, and checks
that every declared package is imported by the tree or listed with its reason (a command, the ambient Node types, or
the standard's own naming).
`exports.test.ts` reads every exported declaration in `src/`, `test/` and `scripts/`, and fails on one no other file
names or one declared twice. `host-docs.test.ts` holds every page's status example, host release and range to the
manifest's exact 2.6.7 beta host, so a page cannot name another release or another range.

### Conformance

`test/conformance` runs every declared method over a fake Atlassian boundary for two synthetic aliases and compares the
answers with `fixtures/conformance.json`. The fixture holds no real account and no secret. To rewrite it:

```sh
RECORD=1 npm test
```

Every other run compares the file and fails on a difference, so nothing rewrites it by accident. Review the diff before
committing: a changed page shape or status answer is a behaviour change.

### Host

`test/host` loads the committed bundle on OpenCode 2.6.7: registration, the RPC door, the skills, and the adoption of
a server entry the person already has. `npx plugin-kit check` runs the contract's own T0 and T1 suite on the same host.
Both bind a host, so on a shared machine run them for one repository at a time.

### Pack

`npm run test:pack` packs the tarball, asserts its file set, checks that the packed entry imports only Node built-ins
and the host module, installs it with an isolated `HOME` and loads it. It is the closest a test comes to what a
consumer installs from a tag.

## A new method

Add the row to `capabilities.methods` in `package.json` first, then the handler and its unit test, then record the
conformance fixture again, then run `npx plugin-kit docs` and `npm run check`. [AGENTS.md](https://github.com/we-the-rebel-alliance/jira-plugin/blob/master/AGENTS.md)
holds the rule and the reason.
