# Release

## What a release is

A release is the tag `v<version>` on a `master` commit whose CI passed. The version is the one in `package.json`;
`v0.0.0` is the first.

Releases are not published to npm. A consumer pins the tag:

```sh
opencode plugin add github:we-the-rebel-alliance/jira-plugin#v0.0.0
```

The committed `dist/` is what the tag installs, so an install needs no build.

## Prepare it

A release is prepared in a pull request, before the tag:

1. Set the version in `package.json` and `package-lock.json`.
2. Add the `CHANGELOG.md` section for that version. The kit never invents one.
3. Merge it, and wait for `master`'s CI to pass.

## Cut it

Only the owner decides a release. The maintainers cut it on a clean `master` that is level with `origin/master`, with
the contract kit:

```sh
npx plugin-kit release 0.0.0 --dry-run
npx plugin-kit release 0.0.0
```

`release` runs every check, then cuts the annotated tag `v0.0.0` locally. Push the tag; never push one on an agent's own
initiative, and never publish from another branch.

## What the workflow does

`.github/workflows/release.yml` calls the organisation's reusable release workflow at the reviewed commit, on the tag:

1. Checks that the tag is on `master` and names the version in `package.json`.
2. Installs Node 24 and runs `npm ci`, then writes `conformance.json` from `npx plugin-kit check --json`.
3. Packs the tarball from the committed `dist/` and writes `SHA256SUMS` over both. Each sum names its file by bare
   name, so `sha256sum -c SHA256SUMS` passes in the folder a person downloads.
4. Creates the GitHub Release at the tag with the tarball, `conformance.json` and `SHA256SUMS`, and generated notes.

The release notes list the features and fixes the release ships.

## Supported versions

Only the latest `0.0.x` release is supported while the plugin is pre-1.0. A fix ships as a new patch release and a
`CHANGELOG.md` entry.
