# Release

## What a release is

A release is the tag `v<version>` on a `master` commit whose CI passed. The version is the one in `package.json`;
`v0.0.0` is the first.

Releases are not published to npm. A consumer pins the tag:

```sh
opencode plugin add github:we-the-rebel-alliance/jira-plugin#v0.0.2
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
npx plugin-kit release 0.0.2 --dry-run
npx plugin-kit release 0.0.2
```

`release` runs every check, then cuts the annotated tag `v0.0.2` locally. Push the tag; never push one on an agent's own
initiative, and never publish from another branch.

## What the workflow does

`.github/workflows/release.yml` runs on the tag:

1. Checks out the tagged commit, installs Node 24 and `npm ci`, and runs `npm run check` again.
2. Checks that the tag names the version in `package.json`.
3. Writes `conformance.json` from `npx plugin-kit check --json`, packs the tarball, writes `SHA256SUMS` over both, and
   checks the files against it. Each sum names its file by bare name, so `sha256sum -c SHA256SUMS` passes in the folder
   a person downloads.
4. Creates the GitHub Release at the tag with the tarball, `conformance.json` and `SHA256SUMS`, and generated notes.

The release notes list the features and fixes the release ships.

## Supported versions

Only the latest `0.0.x` release is supported while the plugin is pre-1.0. A fix ships as a new patch release and a
`CHANGELOG.md` entry.
