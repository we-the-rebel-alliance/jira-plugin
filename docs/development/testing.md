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
manifest's exact 2.6.7 host, so a page cannot name another release or another range.

### Conformance

`test/conformance` runs every declared method over a fake Atlassian boundary for two synthetic aliases and compares the
answers with `fixtures/conformance.json`. The fixture holds no real account and no secret. To rewrite it:

```sh
RECORD=1 npm test
```

Every other run compares the file and fails on a difference, so nothing rewrites it by accident. Review the diff before
committing: a changed page shape or status answer is a behaviour change.

`test/conformance/synthetic-fixture.ts` builds the trusted programmatic synthetic provider fixture through the public
`syntheticProviderFixture(...)` factory, with `createFixture(factory = syntheticProviderFixture)` allowing a matching
public factory to share the same trusted fixture identity. It captures the independent immutable expectation before it
calls the supplied factory once with one argument, and checks only the public side of that result: the exact own data
descriptors, no extra keys, symbols or accessors, recursively frozen contents, plugin identity, accounts, state, inputs
and expected effects. A newer kit that adds `options` and `mcpStatus` is accepted only with both as frozen empty
objects. The fixture module does not claim to inspect hidden adapters or trust. The caller checks trust with its matching
public verifier, and an instrumented disposable copy of the exact installed distribution observes the retained adapters
and tool declarations behind that same module's private table. The combined fixture and caller test proves that
callbacks, tools, fetch, uncertainty, ownership, extra fields, accessors and copies are rejected, that the original
specification stays intact, and that the retained callbacks refuse unknown calls without effects.

It declares two independent synthetic aliases, `work` and `personal`, each with its own site, person and mutable
resources, and synthetic profiles and credentials. It supplies exact positive inputs for each action preview, the probe,
activity, snapshots and dynamic account pair, plus all 55 MCP tool descriptors. All twelve typed action commits and all
22 raw mutating MCP tools have explicit expected account, operation, target and complete before/after state transitions
in `expectedEffects`. Host-local dynamic account administration (`accounts_add` and `accounts_remove`) and the
always-refused `jira.revoke` pair have no provider effect and are not in `expectedEffects`. The adapter validates the
tool, server, account and every argument before dispatch, preserves an explicit `null` input at entry instead of
coercing it to an empty object, derives each recorded effect from the actual call, arguments, mutated state and
destination entity, preserves caller values, refuses property writes for a missing issue without an effect, honours
`maxResults` and `startAt` for project pagination, and rejects unknown tools, foreign servers, wrong aliases, unknown
extra arguments and malformed payloads.

`test/support/jira-fixture-expectation.ts` holds the independent, immutable pre-factory expectation, with
`test/support/jira-fixture-responses.ts` holding exact work and personal mutation responses and
`test/support/jira-fixture-reads.ts` holding a complete independent answer for every supported read tool on both
profiles. `test/conformance/synthetic-fixture.test.ts` checks the factory boundary, trust, complete factory inputs and
callback behaviour, and drives all 34 provider mutations on both profiles with exact responses, ordered effects, full
state transitions and deep sibling snapshots. It proves every refusal leaves zero effects and unchanged state, checks
all 33 read tool descriptors with complete answers or honest refusals, proves the actual time filter narrows a search,
checks project pagination arguments and invalid values, verifies explicit null input and null assignment with an
independent expected after-state, refuses properties on missing issues, and has negative controls for wrong detail,
reordered changed entities, changed payloads, missing arguments, wrong servers and accounts and foreign tools. Provider
attempt tests cover refusals around success, explicit null at entry and a response lost after an applied effect.

### Host

`test/host` loads the committed bundle on OpenCode 2.6.7: registration, the RPC door, the skills, and the adoption of
a server entry the person already has. `npx plugin-kit check` runs the contract's own T0 and T1 suite on the same host.
Both bind a host, so on a shared machine run them for one repository at a time.

`test/host/synthetic-fixture.test.ts` packs the package without running a build, byte-checks the packed entry against
the committed `dist/index.js` and `package.json`, and loads that packed entry on the real OpenCode 2.6.7 SDK host. It
activates with a queued prompt and `resume: false`, propagates activation errors, checks that no model turn event was
emitted, and tears the host down. The vendor MCP tools are registered as real tool-domain entries, each asserting its
own fresh permission before any provider dispatch, as the host's own MCP tool callback does; no test manually asserts a
permission and calls a separate fake executor. Explicit per-method rules cover only a method and the vendor operations
it needs. All thirteen action pairs run on both aliases through the registered RPC and permission doors: each typed
preview is effect-free and has the exact full answer and vendor payload; declined and approved asks are fresh calls with
exact action, resources and chronology before provider dispatch; an approved ask commits once with exact full answer,
provider attempts, payload, effect detail, ordered state, sibling snapshots and changed events; replaying the completed
plan returns the first answer with zero second attempts, effects, state changes or events; both revoke methods refuse on
both aliases without provider attempts, effects or state changes; and a response lost after an applied effect on either
alias leaves one effect and refuses later replay. All 22 raw mutating MCP tools run on both aliases through their
registered callbacks, each proving a fresh decline with no dispatch and a fresh approval with exact response, ordered
attempts, effect detail, state transition, sibling snapshots and dependency permission, plus explicit deny and
read-only refusals. Dynamic accounts are checked across reopened storage with complete alias lists, status entries
including owners, and server registration entries; declined add and remove record full ask details, refused static and
unknown removes leave storage unchanged, and the work and personal sibling identities stay independent. The
`jira.activity` test fixes the clock for each call so it can prove the exact cursor state and string, exact ordered raw
requests including the actual time-filter JQL, two distinguishable non-empty pages, continuation after a restart, an
exact empty terminal page after another restart, continuation from the final cursor after a fourth restart with an
exact empty result, exact filtered pages, and wrong alias, switched owner, tampered cursor and wrong source refusals
with their exact requests and unchanged fixture state. It also checks the complete personal page, owner binding and
event identities.

The pinned `@we-the-rebel-alliance/plugin-contract` v0.8.3 generic conformance worker is not run by these focused
tests. Its synthetic host does not expose the mock MCP backend tools as vendor tool executors for a plugin's own
provider calls, its mock server list carries no connection status, its raw MCP invocation asserts permission separately
from a registered tool callback, and its T1 probes expect a positive plan and commit for `jira.revoke` and provider
effects for the host-local `accounts_add` and `accounts_remove` methods. The direct packed host tests above exercise
those paths through the real registered callbacks without presenting themselves as `runConformance` and without
changing the pinned contract, runtime, manifest, recorded fixtures, bundle or workflow. The conformance fixture and its
caller can also be checked with a separate matching public factory from a disposable copy of the kit distribution, as
the factory test does; no cross-checkout import is added to the plugin. No Jira account, sign-in, outside service or real
provider call is used.

### Pack

`npm run test:pack` packs the tarball, asserts its file set, checks that the packed entry imports only Node built-ins
and the host module, installs it with an isolated `HOME` and loads it. It is the closest a test comes to what a
consumer installs from a tag.

## A new method

Add the row to `capabilities.methods` in `package.json` first, then the handler and its unit test, then record the
conformance fixture again, then run `npx plugin-kit docs` and `npm run check`. [AGENTS.md](https://github.com/we-the-rebel-alliance/jira-plugin/blob/master/AGENTS.md)
holds the rule and the reason.
