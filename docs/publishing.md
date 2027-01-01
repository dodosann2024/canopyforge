# Publishing to npm

The package is [`canopyforge`](https://www.npmjs.com/package/canopyforge) and the npm owner is `dodosann2024`. **Version 0.1.1 is published, and 0.2.0 is prepared.** Further releases use npm trusted publishing (OIDC) from GitHub Actions, so no `NPM_TOKEN` is needed. Ordinary pushes never publish.

## New releases

1. Once only: on npmjs.com, open the settings of the `canopyforge` package and add a GitHub Actions trusted publisher:
   - Organization or user: `dodosann2024`
   - Repository: `canopyforge`
   - Workflow filename: `publish.yml`
   - Allow `npm publish`
2. Raise `version` in `package.json` and `package-lock.json`, put the release date in `CHANGELOG.md`, and merge that to `main`.
3. Publish a GitHub Release whose tag matches the new version.

The workflow runs on GitHub-hosted runners with Node 22.14 and npm 11.6.2. It requests `id-token: write`, packs the library, uploads `canopyforge-*.tgz`, and publishes that tarball.

`npm pack` and `npm publish` build the library first. The tarball contains `dist`, the README files, `CHANGELOG.md`, `LICENSE`, and `THIRD_PARTY_NOTICES.md`.

## The examples and StackBlitz

The projects in `examples/` run on StackBlitz, which installs their dependencies from the web. As long as npm does not have everything they use (`createForest`, the newer species, `canopyforge/r3f`, `canopyforge/glb`, colliders and the shared wind), they install a packed copy of the library from the branch `cursor/examples-package-37ed`, pinned to a commit and served by jsDelivr. GitHub Pages and raw.githubusercontent.com cannot serve that file, because they reject the preflight requests that npm sends on StackBlitz.

`npm run examples:check` builds the examples against the library as it is in the working tree.

## After publishing 0.2.0

The examples on `main` keep installing the packed copy until 0.2.0 is on npm. Switching them earlier would break every StackBlitz link. The switch is ready as one commit on the branch `cursor/examples-from-npm-37ed`. In this order:

1. Replace "unreleased" in `CHANGELOG.md` with the release date, then publish 0.2.0 as described under "New releases".
2. Confirm that npm has it: `npm view canopyforge@0.2.0 version` prints `0.2.0`.
3. Open a pull request from `cursor/examples-from-npm-37ed` and merge it. It changes `canopyforge` in every `examples/*/package.json` to `^0.2.0`.
4. Open all six StackBlitz links in the README and check that each example installs and runs.
5. Only then is the branch `cursor/examples-package-37ed` no longer needed by `main`. Older commits of the examples still install from it.

Remove this section afterwards.
