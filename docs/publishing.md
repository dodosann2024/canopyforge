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
