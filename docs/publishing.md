# Publishing to npm

The package is [`canopyforge`](https://www.npmjs.com/package/canopyforge) and the npm owner is `dodosann2024`. **Version 0.1.0 is published.** Further releases use npm trusted publishing (OIDC) from GitHub Actions, so no `NPM_TOKEN` is needed. Ordinary pushes never publish.

## New releases

1. Once only: on npmjs.com, open the settings of the `canopyforge` package and add a GitHub Actions trusted publisher:
   - Organization or user: `dodosann2024`
   - Repository: `canopyforge`
   - Workflow filename: `publish.yml`
   - Allow `npm publish`
2. Raise `version` in `package.json` and merge that to `main`.
3. Publish a GitHub Release whose tag matches the new version.

The workflow runs on GitHub-hosted runners with Node 22.14 and npm 11.6.2. It requests `id-token: write`, packs the library, uploads `canopyforge-*.tgz`, and publishes that tarball.

`npm pack` and `npm publish` build the library first. The tarball contains `dist`, the README files, `LICENSE`, and `THIRD_PARTY_NOTICES.md`.

## The examples and StackBlitz

The projects in `examples/` run on StackBlitz, which installs their dependencies from the web. As long as npm does not have everything they use (`createForest`, the newer species, `canopyforge/r3f`, `canopyforge/glb`, colliders and the shared wind), they install a packed copy of the library from the branch `cursor/examples-package-37ed`, pinned to a commit and served by jsDelivr. GitHub Pages and raw.githubusercontent.com cannot serve that file, because they reject the preflight requests that npm sends on StackBlitz.

After the next release:

1. In each `examples/*/package.json`, replace the jsDelivr address with the released version, for example `"canopyforge": "^0.2.0"`.
2. Delete the branch `cursor/examples-package-37ed`.
3. Remove the notes about version 0.1.1 from the README files and from `website/guide` and `website/zh/guide`.

`npm run examples:check` builds the examples against the library as it is in the working tree.
