# Verification record — 0.2.0

**Verdict:** the 0.2.0 build passes static checks, 45 automated core/service
tests, 57 assertions in a real Obsidian 1.15.1 window, and a read-only pass over
10 real vault Canvas files. No JavaScript errors were captured by Obsidian
during the end-to-end run. Every text/file/link content payload in those 10
real Canvases is preserved exactly by the clean deterministic round trip.

Environment: macOS (Apple silicon), Node 24.6.0, npm 11.19.0, Obsidian 1.15.1
(installer 1.15.1), plugin `canvas-markdown-roundtrip` 0.2.0.

## Static checks, tests, and build

Run:

```bash
npm run check
```

This runs ESLint with `eslint-plugin-obsidianmd`'s recommended rules,
type-checking via the build, Vitest, and the production esbuild bundle.

Result at 0.2.0:

| Gate | Result |
| --- | --- |
| ESLint | 0 errors, 0 warnings |
| TypeScript | passes with strict mode, `noUncheckedIndexedAccess`, `noImplicitReturns` |
| Vitest | **6 files, 45 tests passed** |
| Production build | succeeds; `main.js` is a self-contained CJS bundle whose only runtime external is `obsidian` |
| DOM injection scan | 0 `innerHTML` occurrences in `main.js`; the HTML-entity helper was redirected to its table implementation in the build |
| Network/runtime scan | no `fetch`, `XMLHttpRequest`, WebSocket, or remote runtime dependency in `main.js` |

Test suites:

| File | What it proves |
| --- | --- |
| `canvas-to-markdown.test.ts` | clean labels, card-local Markdown containers, unshifted heading levels, duplicate anchors, explicit file/link/group rendering, warnings, empty inputs |
| `markdown-to-canvas.test.ts` | outline detection, preamble, explicit file/link container rules, malformed-container fallback, callout groups, unresolved link preservation, fenced code safety, frontmatter warning, anchors |
| `roundtrip.test.ts` | exact text recovery for Markdown-in-Canvas edge cases and file/link lookalikes; fixed-point round trips including headings, repeated titles, links, files, cycles and groups; **60 deterministic randomized maps** checked for idempotence, Canvas validity, exact text payloads and non-overlapping cards; backward-link order stability |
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

**Result: 57 passed assertions, 0 captured JS errors.**

Highlights from the run:

- plugin commands registered and preview modal opens in the real window;
- preview reported **6 节 · 5 条连线 · 1 个分组** for the demo Canvas;
- written `demo.md` equals the preview text exactly;
- preview contains no state metadata, comments, NUL, or lossless payload;
- Reading view renders the group as a native callout;
- Reading view renders the new `canvas-card` callout with its nested H1/H2 and
  list intact; the in-memory bridge rewrites the generated `#why-it-works`
  anchor to `data-href="#Why it works"` and a real `link.click()` moved the
  reading pane from scroll 0 to 565 px, placing the target heading at 77 px
  from the top;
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
- with exact snapshots disabled, a dedicated 7-card Canvas round-tripped every
  payload exactly: H1/H2 in a card stayed H1/H2, connection-looking text did not
  become an edge, embed-looking text stayed text, and leading/trailing spaces
  were retained;
- `dev:errors` returned `No errors captured.`

Sanitized machine report:
  [`docs/evidence/obsidian-e2e-0.2.0.json`](evidence/obsidian-e2e-0.2.0.json).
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
| Canvas files | 10 |
| Nodes | 424 |
| Edges | 414 |
| Groups | 1 |
| Convertible sections | 423 |
| Emitted connections | 414 |
| Generation warnings | 0 |
| Generated Canvas valid | **10 / 10** |
| Canonical Markdown → Canvas → Markdown idempotent | **10 / 10** |
| Text/file/link content payloads preserved exactly | **423 / 423** |
| Output free of state junk / `undefined` / `[object Object]` / NUL | **10 / 10** |
| Original Canvas content hash unchanged | **yes** |

Sanitized aggregate:
[`docs/evidence/real-vault-validation-summary.json`](evidence/real-vault-validation-summary.json).

The real files include long prose cards, headings inside cards, repeated short
labels, Chinese text and titles, a 106-node map, a 105-node group-bearing map
with cycles/duplicates, and 10 files of varying sizes including a 55-node map.
No user text, file names, or personal data from that vault is copied into the
repository or this report.

## Delivery and settings checks

- The Obsidian plugin settings tab was opened in the live app on the 0.2.0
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
- Release `0.2.0` was published by the same tag-triggered workflow. The
  workflow's recorded evidence confirms `draft: false`, `prerelease: false`,
  and three uploaded assets. Anonymous downloads returned HTTP 200 for
  `main.js` (168554 bytes), `manifest.json` (528 bytes), and `styles.css`
  (2519 bytes); all three byte-for-byte matched the freshly built local
  release package and its SHA-256 sums. Machine evidence:
  [`docs/evidence/github-release-0.2.0.json`](evidence/github-release-0.2.0.json) and
  [`docs/evidence/github-public-verification-0.2.0.json`](evidence/github-public-verification-0.2.0.json).
- The current manifest also declares optional `fundingUrl` links for WeChat Pay
  and Alipay, pointing to the two QR-code subsections in the README. The plugin
  itself still makes no network requests and has no payment or feature gate.
- The Obsidian Community listing is live at
  <https://community.obsidian.md/plugins/canvas-markdown-roundtrip> and an
  anonymous request returned HTTP 200. The public page now reports version `0.2.0`,
  desktop and mobile support, Obsidian 1.13.0+, MIT license, categories
  **Canvas / Export / Editing**, **Health: Excellent**, and **Review: Passed**.
  A scan for `0.2.0` at commit `5d29cc4` completed; its only note was the same
  non-blocking recommendation about GitHub artifact attestations. Network,
  behavior, dependency, and code-obfuscation checks passed, and **build
  verification** confirmed the release `main.js` is reproducible byte-for-byte
  from source. The updated directory long description mentions the optional
  WeChat Pay / Alipay tips; both QR images render in the listing README, and the
  public page shows a **Support** link to the README's WeChat Pay section.
  Evidence: [`docs/evidence/community-listing-0.2.0.json`](evidence/community-listing-0.2.0.json);
  the earlier [`community-listing-0.1.0.json`](evidence/community-listing-0.1.0.json)
  remains as history.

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
