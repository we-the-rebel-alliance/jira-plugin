# CI

Every job runs on the organisation's own runners: `boxd-public`, the public fleet. Every action is pinned by commit,
never by tag, and every checkout sets `persist-credentials: false`.

## The check

`.github/workflows/ci.yml` runs on a push to `master`, on every pull request and on a manual run. A newer run of a pull
request cancels the older one; a run on `master` is never cancelled.

The required check is named `ci`. It needs the `docs` job and reads its result, so a site that does not build turns the
`ci` check red rather than leaving it absent.

| Job | Runs |
|---|---|
| `docs` | `python3 -m venv .venv`, `pip install -r docs/requirements.txt`, `mkdocs build --strict` |
| `ci` | the `docs` job's result, then `actionlint` over the workflows from a release checked against its published checksums, Node 24, `npm ci`, the committed bundle is current, and `npm run check` |

## The site

`.github/workflows/docs.yml` publishes the site to GitHub Pages. It runs on a push to `master` that changes the site or
the README, and on a manual run.

- `build` installs `docs/requirements.txt` and runs `mkdocs build --strict`, then uploads the site, on a push to
  `master`.
- `deploy` runs only on a push to `master`, and never in a pull request and never from another branch through a manual
  run. It publishes the uploaded site to the `github-pages` environment.

Turning Pages on is a repository setting, which the maintainers hold.

## The release

`.github/workflows/release.yml` runs on a `v*` tag. [Release](release.md) has its steps.
