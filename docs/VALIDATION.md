# Verification record — 0.1.0

**Verdict:** the 0.1.0 build passes static checks, 41 automated core/service
tests, 42 assertions in a real Obsidian 1.15.1 window, and a read-only pass over
9 real vault Canvas files. No JavaScript errors were captured by Obsidian
during the end-to-end run.

Environment: macOS (Apple silicon), Node 24.6.0, npm 11.19.0, Obsidian 1.15.1
(installer 1.15.1), plugin `canvas-markdown-roundtrip` 0.1.0.

## Static checks, tests, and build

Run:

```bash
npm run check
```

This runs ESLint with `eslint-plugin-obsidianmd`'s recommended rules,
type-checking via the build, Vitest, and the production esbuild bundle.

Result at 0.1.0:

| Gate | Result |
| --- | --- |
| ESLint | 0 errors, 0 warnings |
| TypeScript | passes with strict mode, `noUncheckedIndexedAccess`, `noImplicitReturns` |
| Vitest | **6 files, 41 tests passed** |
| Production build | succeeds; `main.js` is a self-contained CJS bundle whose only runtime external is `obsidian` |
| DOM injection scan | 0 `innerHTML` occurrences in `main.js`; the HTML-entity helper was redirected to its table implementation in the build |
| Network/runtime scan | no `fetch`, `XMLHttpRequest`, WebSocket, or remote runtime dependency in `main.js` |

Test suites:

| File | What it proves |
| --- | --- |
| `canvas-to-markdown.test.ts` | clean titles, nested heading safety, duplicate anchors, file/link/group rendering, nested formatting, warnings, empty inputs |
| `markdown-to-canvas.test.ts` | outline detection, preamble, file/link detection rules, callout groups, unresolved link preservation, fenced code safety, frontmatter warning, anchors |
| `roundtrip.test.ts` | fixed-point round trips including headings, repeated titles, links, files, cycles and groups; **60 deterministic randomized maps** checked for idempotence, Canvas validity and non-overlapping cards; backward-link order stability |
| `layout-and-validation.test.ts` | reading-order grid, layered layout, group containment, determinism, empty input, spec validation errors |
| `conversion-service.test.ts` | preview/state logic, snapshot restore after deleting a target, edited source fallback, Obsidian-normalized Canvas equivalence, disabled-state cleanup |
| `heading-anchors.test.ts` | GFM slug (including duplicates and Chinese) → heading text mapping; body-heading collision avoidance |

Run:

```bash
npm test
```

## Real Obsidian window

Prerequisites:

- enable Obsidian's official CLI in *Settings → General → Advanced*;
- open the synthetic `test-vault/` in Obsidian;
- run `npm run test:obsidian`.

`scripts/verify-obsidian.mjs` uses only Obsidian's official CLI (`eval`,
`command`, `open`, `plugin:reload`/`reload`, `dev:errors`, `dev:screenshot`) and
file checks. It reloads the window, then drives the real UI and inspects the
real vault. It asserts rather than merely logging.

**Result: 42 passed assertions, 0 captured JS errors.**

Highlights from the run:

- plugin commands registered and preview modal opens in the real window;
- preview reported **6 节 · 5 条连线 · 1 个分组** for the demo Canvas;
- written `demo.md` equals the preview text exactly;
- preview contains no state metadata, comments, NUL, or lossless payload;
- Reading view renders the group as a native callout;
- the in-memory bridge rewrites the generated `#why-it-works` anchor to
  `data-href="#Why it works"` and a real `link.click()` moved the reading pane
  from scroll 0 to 417 px, placing the target heading at 77 px from the top;
- deleting the Canvas target and converting the unchanged Markdown restored the
  snapshot byte-for-byte (`sha256 8284f047160f306aa2ba14e3c522b8f5afb5a78c5de1662ed43f25c301fb4d9c`);
- editing the Markdown target and converting again shows the explicit overwrite
  warning and **Replace target** (`mod-warning`); confirming removes the
  target-only text and updates state; no overwrite happened silently;
- a frontmatter-bearing plain Markdown note produced 2 expected warnings,
  3 deterministic cards, 1 labelled connection, and invisible section-order
  metadata; the round trip returned the original Markdown, frontmatter and H1
  unchanged;
- Obsidian preserved the `canvasMarkdownRoundtrip` top-level metadata;
- `dev:errors` returned `No errors captured.`

Sanitized machine report:
[`docs/evidence/obsidian-e2e-0.1.0.json`](evidence/obsidian-e2e-0.1.0.json).
The original screenshots are committed under
[`docs/evidence/screenshots/`](evidence/screenshots/).

Observed directly during debugging and covered by the service tests: Obsidian
may reformat a Canvas's JSON and snap file-node boxes after opening it. The
snapshot matcher treats JSON whitespace/key order and file/link node sizes as
renderer normalization; moving or editing cards still invalidates the match.

## Real existing vault (read-only)

Run against a copy of the live test material (the script opens files read-only):

```bash
npm run validate:vault -- '/path/to/ObsidianVault'
```

The report is written to `artifacts/real-vault-validation.json` and is not
committed because it contains local paths/filenames. Aggregate result:

| Metric | Result |
| --- | ---: |
| Canvas files | 9 |
| Nodes | 419 |
| Edges | 410 |
| Groups | 1 |
| Convertible sections | 418 |
| Emitted connections | 410 |
| Generation warnings | 0 |
| Generated Canvas valid | **9 / 9** |
| Canonical Markdown → Canvas → Markdown idempotent | **9 / 9** |
| Output free of state junk / `undefined` / `[object Object]` / NUL | **9 / 9** |
| Original Canvas content hash unchanged | **yes** |

Sanitized aggregate:
[`docs/evidence/real-vault-validation-summary.json`](evidence/real-vault-validation-summary.json).

The real files include long prose cards, headings inside cards, repeated short
labels, Chinese text and titles, a 106-node map, a 105-node group-bearing map
with cycles/duplicates, and 9 files of varying sizes. No user text, file names,
or personal data from that vault is copied into the repository or this report.

## Delivery and settings checks

- The Obsidian plugin settings tab was opened in the live app after the final
  build: 12 setting rows, 4 sliders, and 5 toggles rendered, including both
  sections, descriptions, and current values. Changing **Card width** to 440
  updated both the in-memory setting and `data.json`; it was restored to 420
  afterwards. No JavaScript errors were captured.
- After validation sign-off the GitHub repository was changed from private to
  public. An unauthenticated request to the GitHub REST API returned HTTP 200,
  `private: false`, `visibility: public`, `fork: false`, default branch `main`,
  and SPDX license `MIT`.
- Release `0.1.0` was confirmed published (`draft: false`, `prerelease: false`).
  Anonymous downloads of `main.js`, `manifest.json`, and `styles.css` returned
  HTTP 200 and byte-for-byte matched the local release assets and SHA-256
  checksums (`main.js` 165716 bytes, `manifest.json` 318 bytes, `styles.css`
  2519 bytes). Machine evidence:
  [`docs/evidence/github-public-verification.json`](evidence/github-public-verification.json).
- The release itself was built and attached by the repository's tag-triggered
  GitHub Actions workflow using the job-scoped `GITHUB_TOKEN`; no token is
  stored in source. The workflow then verified the published asset list and
  recorded [`docs/evidence/github-release-0.1.0.json`](evidence/github-release-0.1.0.json).
- The Obsidian Community listing is live at
  <https://community.obsidian.md/plugins/canvas-markdown-roundtrip> and an
  anonymous request returned HTTP 200. The public page reports version `0.1.0`,
  desktop and mobile support, Obsidian 1.13.0+, MIT license, categories
  **Canvas / Export / Editing**, **Health: Excellent**, and **Review: Passed**.
  The plugin's automated review completed; its only note was a non-blocking
  recommendation about GitHub artifact attestations. Network, behavior,
  dependency, and code-obfuscation checks passed. Evidence:
  [`docs/evidence/community-listing-0.1.0.json`](evidence/community-listing-0.1.0.json).

## What was not claimed

- The listing has passed the directory's automated review; future updates can
  trigger another review, and the plugin is maintained independently of
  Obsidian. The optional artifact-attestation recommendation is not yet
  implemented.
- The clean conversion is not advertised as preserving every cosmetic field
  without the optional snapshot; see [FORMAT.md](FORMAT.md) for the precise
  mapping and loss model.
- Obsidian's internal window was driven through its official CLI, not through
  blind image-only automation. Screenshots were captured by Obsidian's own
  `dev:screenshot` developer command.
