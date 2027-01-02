# CI/CD design

## Why

Every pull request already runs the tests on Linux with Node 22. Nothing
checks newer Node versions, and there is no way to release. This adds both,
without publishing anything yet.

## Goals

- Test on Node 24 as well as Node 22.
- Test on macOS and Windows as well as Linux. Windows fails until task 16 is
  done, without failing the workflow run.
- Lint the README and `docs/` with tidemark itself on every pull request.
- Have a release workflow ready for v1, started by hand from `main`.

## Non-goals

- Publishing to npm now. `"private": true` stays in `package.json`, so npm
  refuses to publish until it is removed.
- Publishing on every merge, automatic version bumps, coverage, a code linter.

## Approaches

1. **Release by hand from the Actions tab (picked).** One deliberate step,
   with an approval before publishing.
2. **Release when a tag is pushed.** Fewer clicks, but a mistaken tag starts
   a release, and the tag exists even when the tests then fail.
3. **Release on every merge.** Too much for a project before v1.

## Design

**Pull request 1, checks.** In `ci.yml`, the job `test` keeps its name and
Node version, because the `main` ruleset requires that check. It gains a step
that runs tidemark on `README.md` and `docs/`. A second job runs the tests on
Node 24, and a third runs them on macOS and Windows with Node 22.

**Pull request 2, releases.** A new `release.yml`, started by hand, that only
runs on `main`. It runs the tests, publishes to npm with trusted publishing
(no stored token), then creates the tag and the GitHub release from the
version in `package.json`. If a step after the publish fails, re-running that
run skips the publish and finishes the rest, because it finds this commit
already on npm. Publishing waits for approval through a GitHub
environment. `package.json` gets what an installed command needs: `bin`,
`files` and `repository`, plus a `#!` line in `bin/tidemark.js`.

## Before the first release

Done by the maintainer. Pull request 2 can merge before any of it, because the
workflow reads the name from `package.json`.

1. Choose the package name. `tidemark` on npm belongs to the account `ashotp`,
   so it needs that owner's agreement, or another name such as a scoped one.
2. Publish a 0.0.0 placeholder by hand. npm adds a trusted publisher only to a
   package that exists.
3. Set the version and remove `"private": true`.
4. Link the repository as a trusted publisher on npm, just before releasing:
   a new link expires unless it is used within 2 days. Allow `npm publish` on
   it, which is off for new links.
