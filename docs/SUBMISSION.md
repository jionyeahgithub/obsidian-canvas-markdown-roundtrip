# Release and community-directory checklist

## Current state (0.2.0)

- [x] Installable plugin bundle: `main.js`, `manifest.json`, `styles.css`
- [x] MIT `LICENSE`, README in English and Chinese, privacy statement, changelog
- [x] Version `0.2.0` in `manifest.json`, `package.json`, `package-lock.json`,
      `versions.json`, and this changelog
- [x] No network, telemetry, ads, accounts, or payment required for plugin use
- [x] `isDesktopOnly: false`; runtime imports only Obsidian APIs
- [x] No default hotkey, no plugin ID inside command IDs, no sample code
- [x] Declarative settings definitions for Obsidian 1.13+ search
- [x] 45 automated Vitest checks, 57 real Obsidian E2E assertions, and
      read-only real-vault evidence
- [x] GitHub repository created as private, validated, then made public
- [x] GitHub releases `0.1.0` and `0.2.0` published with verified assets
- [x] Release `0.2.0` assets were anonymously downloaded and matched the local
      release package byte-for-byte; see
      `docs/evidence/github-public-verification-0.2.0.json`
- [x] Submitted via community.obsidian.md, published, and passed the automated
      community review for both `0.1.0` and `0.2.0`
- [x] Public listing currently reports version `0.2.0`, **Health: Excellent**,
      **Review: Passed**, categories **Canvas / Export / Editing**, desktop and
      mobile support, and MIT license
- [x] Optional coffee-tip QR codes for WeChat Pay and Alipay are in both
      READMEs and linked through `fundingUrl` in `manifest.json`

Public listing: <https://community.obsidian.md/plugins/canvas-markdown-roundtrip>

The automated review's only note is a non-blocking recommendation: release
assets do not have GitHub artifact attestations. Network requests, behavior,
dependencies, code-obfuscation, and build verification all passed. Build
verification reproduced the release `main.js` byte-for-byte. The
GitHub-to-Obsidian account link is connected as `jionyeahgithub`; the public
listing is live and anonymous requests return HTTP 200.

## Publishing a release

1. Ensure `npm run check` passes on the exact commit.
2. Run `npm run test:obsidian` on macOS with Obsidian CLI enabled.
3. Set the same semver in `package.json`, `package-lock.json`, `manifest.json`,
   and `versions.json`. `npm version X.Y.Z --no-git-tag-version` updates them
   using `version-bump.mjs`; use a real semver tag without a `v` prefix.
4. Add `docs/release-notes-X.Y.Z.md` and commit all installable source and docs.
5. Push `main`, then push the exact tag `X.Y.Z`. The numeric tag triggers
   `.github/workflows/release.yml`, which:
   - runs `npm ci` and `npm run package:release` (lint, 45 tests, build);
   - builds `main.js`, `manifest.json`, `styles.css`;
   - uploads those three assets to the tag's release and publishes it;
   - checks names, non-zero sizes, `draft: false`, and `prerelease: false`.
6. A push to `main` also triggers `.github/workflows/record-release.yml`. It
   waits for the manifest's release, verifies its assets, and commits
   `docs/evidence/github-release-X.Y.Z.json` back to `main`.
7. After the tag build, pull the evidence commit, run `npm run package:release`,
   and download the public release assets anonymously to confirm byte equality.
8. On the Obsidian Community entry management page select **Check for new
   releases**. Wait for the new version's review to complete and recheck the
   public listing before announcing the update.

Never commit `artifacts/`, `test-vault/`, `.canvas-markdown-roundtrip/`, any
personal vault data, or GitHub tokens. `main.js` is generated and gitignored, so
it is attached to the GitHub release rather than committed. `manifest.json` and
`versions.json` stay in the repository.

## Public listing details

- Entry URL: <https://community.obsidian.md/plugins/canvas-markdown-roundtrip>
- Owner: `jionyeahgithub` (Obsidian profile display name `xiaomiim`)
- Short description: “Convert Canvas diagrams to clean Markdown documents and
  back again.”
- Listing long description: 869 characters, updated for the 0.2.0 container
  semantics and optional WeChat Pay / Alipay tips in the README.
- Categories: Canvas, Export, Editing. Payments: Free. Platforms: desktop and
  mobile. License: MIT. Minimum app version: 1.13.0.
- Manifest `fundingUrl` has two labeled links to the README's `#wechat-pay` and
  `#alipay` sections; both QR images render in the public listing README.
- Donation images: `docs/images/donate-wechat.jpg` and
  `docs/images/donate-alipay.jpg` (user-provided QR codes, displayed at
  200 px wide in both READMEs).

## Release notes

Release notes live in `docs/release-notes-0.1.0.md` and
`docs/release-notes-0.2.0.md`. The 0.2.0 notes record the Canvas Markdown
fidelity fix and the optional coffee-tip links.

## Official references

- <https://docs.obsidian.md/plugins/releasing/submit-plugin>
- <https://docs.obsidian.md/community-directory/developer-policies>
- <https://docs.obsidian.md/community-directory/submission-requirements-for-plugins>
- <https://docs.obsidian.md/community-directory/manage-entry>
- <https://docs.obsidian.md/manifest#fundingUrl>
