# CI

Every job runs on the organisation's own runners: `boxd-public`, the public fleet. Every action is pinned by commit,
never by tag, and every checkout sets `persist-credentials: false`.

## The check

`.github/workflows/ci.yml` runs on a push to `master`, on every pull request and in the merge queue. A newer run of a
pull request cancels the older one; a run on `master` is never cancelled.

The `plugin` job calls the organisation's reusable plugin CI at the reviewed commit
`b05dc2ef3d171ecce412b4bae157f82f879744ac`, which installs OpenCode 2.6.7. It runs the
code gate (lint, typecheck, the committed bundle, the tests, `plugin-kit check` and the generated docs check), the docs
build with `mkdocs build --strict`, actionlint over the workflows and the OpenCode install smoke test.

The `repo-check` job calls the organisation's reusable repository check at `master`, which applies the repository
standard in Decision 0058: the README's managed header and sections, the `AGENTS.md` baseline and its budget,
CODEOWNERS, the docs' OpenMono pins, the workflows' pins and runner labels, and the house style.

The pack test is not one of the reusable workflow's steps, so it stays as the `pack` job.

The workflow sets `NODE_EXTRA_CA_CERTS` to `/etc/ssl/certs/ca-certificates.crt`, so `actions/setup-node` and `npm ci`
in the `pack` and `brand` jobs trust the certificate of the `boxd-public` runner's egress proxy. The called workflows
set their own.

The `docs` job builds the site here as well and proves the built site carries its OpenMono and Inter faces and asks no
font host, so the organisation's repository check sees the font proof even though the reusable plugin CI also builds the
site. The `brand` job runs `node scripts/brand-guard.mjs` over the source, docs, skills, tests, scripts and changelog, then runs its `--self-test` to prove it refuses planted names in text, in a path and in an extensionless file.

The required check is named `ci`. It needs `plugin`, `pack`, `brand`, `docs` and `repo-check`, and reads their
results, so a failed job turns the `ci` check red rather than leaving it absent.

| Job | Runs |
|---|---|
| `plugin` | the reusable plugin CI: `check`, `docs`, `actionlint` and `install` |
| `pack` | `npm ci --ignore-scripts`, then `npm run test:pack` |
| `brand` | `node scripts/brand-guard.mjs`, then `node scripts/brand-guard.mjs --self-test` |
| `docs` | `mkdocs build --strict`, then the built-site font check |
| `repo-check` | the reusable repository check: the standard in Decision 0058 |
| `ci` | the other jobs' results |

## The site

`.github/workflows/docs.yml` calls the organisation's reusable docs publish workflow. The build runs on a push to
`master` and on a manual run; the deploy runs only on a push to `master`, so a manual run from another branch builds and
stops. It publishes the site to the `github-pages` environment.

Turning Pages on is a repository setting, which the maintainers hold.

## The release

`.github/workflows/release.yml` calls the organisation's reusable release workflow on a `v*` tag.
[Release](release.md) has its steps.
