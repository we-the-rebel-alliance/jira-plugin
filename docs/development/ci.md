# CI

Every job runs on the organisation's own runners: `boxd-public`, the public fleet. Every action is pinned by commit,
never by tag, and every checkout sets `persist-credentials: false`.

## The check

`.github/workflows/ci.yml` runs on a push to `master`, on every pull request and in the merge queue. A newer run of a
pull request cancels the older one; a run on `master` is never cancelled.

The `plugin` job calls the organisation's reusable plugin CI, pinned to the commit the organisation reviewed. It runs
the code gate (lint, typecheck, the committed bundle, the tests, `plugin-kit check` and the generated docs check), the
docs build with `mkdocs build --strict`, actionlint over the workflows and the OpenCode install smoke test.

The pack test is not one of the reusable workflow's steps, so it stays as the `pack` job.

The required check is named `ci`. It needs `plugin` and `pack`, and reads their results, so a failed job turns the `ci`
check red rather than leaving it absent.

| Job | Runs |
|---|---|
| `plugin` | the reusable plugin CI: `check`, `docs`, `actionlint` and `install` |
| `pack` | `npm ci --ignore-scripts`, then `npm run test:pack` |
| `ci` | the other jobs' results |

## The site

`.github/workflows/docs.yml` calls the organisation's reusable docs publish workflow. The build runs on a push to
`master` and on a manual run; the deploy runs only on a push to `master`, so a manual run from another branch builds and
stops. It publishes the site to the `github-pages` environment.

Turning Pages on is a repository setting, which the maintainers hold.

## The release

`.github/workflows/release.yml` calls the organisation's reusable release workflow on a `v*` tag.
[Release](release.md) has its steps.
