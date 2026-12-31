# Publishing to npm

The package name is `canopyforge` and the npm owner is `dodosann2024`. **It has not been published yet.** The first release is published by hand from a packed tarball. Later releases use npm trusted publishing (OIDC) from GitHub Actions, so no `NPM_TOKEN` is needed. Ordinary pushes never publish.

## First release

1. Sign in to npm as `dodosann2024`.
2. Run the **Publish to npm** workflow with **Run workflow** and download the `canopyforge-tgz` artifact. A manual run only packs the library.
3. Publish that tarball:

```bash
npm publish ./canopyforge-0.1.0.tgz --access public
```

Afterwards, put `npm install canopyforge three` first in the installation section of every README, and remove the note that publishing is pending.

## Later releases

1. On npmjs.com, open the settings of the `canopyforge` package and add a GitHub Actions trusted publisher:
   - Organization or user: `dodosann2024`
   - Repository: `canopyforge`
   - Workflow filename: `publish.yml`
   - Allow `npm publish`
2. Publish a GitHub Release whose tag matches the version in `package.json`.

The workflow runs on GitHub-hosted runners with Node 22.14 and npm 11.6.2. It requests `id-token: write`, packs the library, uploads `canopyforge-*.tgz`, and publishes that tarball.

`npm pack` and `npm publish` build the library first. The tarball contains `dist`, the README files, `LICENSE`, and `THIRD_PARTY_NOTICES.md`.
