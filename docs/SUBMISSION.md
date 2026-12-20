# Release and community-directory checklist

## Current state (0.1.0)

- [x] Installable plugin bundle: `main.js`, `manifest.json`, `styles.css`
- [x] MIT `LICENSE`, README in English and Chinese, privacy statement, changelog
- [x] Version `0.1.0` in `manifest.json`, `package.json`, `versions.json`, and
      this changelog
- [x] No network, telemetry, ads, accounts, or payment
- [x] `isDesktopOnly: false`; runtime imports only Obsidian APIs
- [x] No default hotkey, no plugin ID inside command IDs, no sample code
- [x] Declarative settings definitions for Obsidian 1.13+ search
- [x] Automated tests, real Obsidian E2E evidence, real-vault read-only evidence
- [x] GitHub repository created as private, validated, then made public
- [x] GitHub release `0.1.0` with release assets (pushed tag triggers
      `.github/workflows/release.yml`, which builds and attaches the assets)
- [x] Repository made public after validation sign-off; anonymous API check
      returned `private: false`, `visibility: public`
- [x] Release asset names, non-zero sizes, non-draft/non-prerelease state, and
      anonymous HTTP downloads verified; downloaded bytes match local release
      build hashes (see `docs/evidence/github-public-verification.json`)
- [x] Submitted via community.obsidian.md, published, and passed the automated
      community review (Health: Excellent, Review: Passed)

Public listing: <https://community.obsidian.md/plugins/canvas-markdown-roundtrip>

The automated review's only note is a non-blocking recommendation: release
assets do not have GitHub artifact attestations. Network requests, behavior,
dependencies, and code-obfuscation checks all passed. The GitHub-to-Obsidian
account link is connected as `jionyeahgithub`; the public listing is live and
anonymous requests return HTTP 200.

## Publishing privately first

The repository is intended to be created as **private** on GitHub under the
authenticated account. Push only the source and sanitized evidence; never push
`artifacts/`, `test-vault/`, `.canvas-markdown-roundtrip/`, or any personal
vault data.

`main.js` is generated and gitignored, so it is not committed. Attach the
freshly built `main.js` (plus manifest and optional styles) to the GitHub
release. `manifest.json` and `versions.json` stay in the repository.

## Release 0.1.0

1. Ensure `npm run check` passes on the exact commit.
2. Run `npm run test:obsidian` on macOS with Obsidian CLI enabled.
3. Build release assets from a clean checkout (the GitHub Actions release
   workflow performs the same steps when the `0.1.0` tag is pushed):

   ```bash
   npm ci
   npm run build
   # attach: main.js, manifest.json, styles.css
   ```

4. Use the tag `0.1.0` (must equal `manifest.json` version). The
   `Publish GitHub Release` workflow uploads `main.js`, `manifest.json`, and
   `styles.css`, publishes the draft release, and verifies the three asset
   names, non-zero sizes, non-draft state, and non-prerelease state.
5. Verify that a clean vault can enable the release assets, then retain the
   evidence.

The release workflow is limited to `0.1.0`; future versions should add their
tag to its trigger deliberately.

## Public listing

After maturity sign-off:

1. Make the GitHub repository public.
2. Sign in at <https://community.obsidian.md> with the Obsidian account.
3. Connect the owning GitHub account in the Community profile.
4. Add the plugin using the repository URL
   `https://github.com/jionyeahgithub/obsidian-canvas-markdown-roundtrip`.
5. Confirm the developer policies and submit.
6. Address automated/human feedback; publish a new semver GitHub release for any
   change to installable files.

Official references:

- <https://docs.obsidian.md/plugins/releasing/submit-plugin>
- <https://docs.obsidian.md/community-directory/developer-policies>
- <https://docs.obsidian.md/community-directory/submission-requirements-for-plugins>
- <https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines>

## Listing copy

Name: **Canvas Markdown Roundtrip**

Description (under 250 characters, ends with a period):

> Convert Canvas diagrams to clean Markdown documents and back again.

Author: `jionyeahgithub`

No funding URL is set.

## Release notes for 0.1.0

Initial private validation release. See `CHANGELOG.md`. Highlights: clean
bidirectional conversion, preview and safe replacement, optional lossless
snapshots, bilingual UI, real Obsidian link navigation, automated tests and
real-app verification.
