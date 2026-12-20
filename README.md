# Canvas Markdown Roundtrip

[中文说明](README.zh-CN.md) · [Format rules](docs/FORMAT.md) · [Verification](docs/VALIDATION.md)

**Convert Canvas diagrams to clean Markdown documents — and bring them back again.**

Canvas Markdown Roundtrip is a free, local-only Obsidian community plugin. It
does not paste node ids, coordinates, base64, HTML comments, or hidden metadata
into your document. The Markdown looks like something a person wrote; the
Canvas looks like something a person laid out.

![Canvas Markdown Roundtrip preview inside Obsidian](docs/images/canvas-to-markdown-preview.png)

## What it does

- **Canvas → Markdown** produces readable H2 sections, natural titles, file
  embeds, URL autolinks, group callouts, and labelled navigation links.
- **Markdown inside a text card stays Markdown.** A card's headings of every
  level, lists, quotes, tables, code fences, links, and even connection-looking
  lines are never reinterpreted as document structure. Rich text cards use a
  visible `canvas-card` callout; short plain-text cards remain simple headings.
- **No accidental node-type changes.** File nodes and link nodes use visible
  `canvas-file` / `canvas-link` containers, so literal `![[embed]]` or
  `<https://…>` text inside a normal text card stays text.
- **Markdown → Canvas** produces a valid JSON Canvas with a deterministic
  left-to-right map, compact cluster boxes for groups, and readable card sizes.
- **Clean by default.** No generated metadata is written into the document.
  `## A very long paragraph…` is never used as a heading: long prose gets a
  short natural heading while the complete paragraph stays in the body.
- **Safe by default.** A preview shows the exact result and target. Replacing a
  different existing file needs a separate red **Replace target** action.
- **Lossless when it can be.** An optional hidden sidecar remembers the last
  exact Markdown + Canvas pair. An unchanged side restores the other side without
  touching the visible document. Unchanged Canvas files keep their original
  layout through a round trip.
- **Works for real Obsidian notes.** YAML frontmatter and a mismatched H1 are
  kept by the snapshot; ordinary Markdown headings inside a card keep their
  original level inside its container. Generated `#slug` links work natively in
  Obsidian's Reading view and remain portable Markdown anchors.
- **No network. No telemetry. No account. Free.**

![A synthetic demo Canvas before conversion](docs/images/source-canvas.png)

## Install

### From the community directory

Search for **Canvas Markdown Roundtrip** in *Settings → Community plugins →
Browse*. The plugin is listed in the official Obsidian Community directory and
has passed the automated review.

### Manual / development install

1. Download the release assets or build this repository.
2. Put `main.js`, `manifest.json`, and `styles.css` in:

   ```text
   <your-vault>/.obsidian/plugins/canvas-markdown-roundtrip/
   ```

3. Reload Obsidian and enable **Canvas Markdown Roundtrip** under *Community
   plugins*.

Requires Obsidian 1.13.0 or later. Works on desktop and mobile.

## Use

With a `.canvas` or `.md` file open:

- click the ribbon's left/right arrow icon;
- run **Convert current file** from the command palette;
- run **Convert Canvas to Markdown** or **Convert Markdown to Canvas**; or
- right-click the file in the file explorer and choose its conversion action.

The preview shows the target path, stats (sections, connections, groups), warnings,
and the exact output. Press **Convert** to write the sibling file (`note.canvas`
↔ `note.md`). If a different target already exists, the preview shows a warning
and the primary action becomes **Replace target**. An identical target needs no
write and offers only **Close**.

Commands use the IDs `canvas-markdown-roundtrip:canvas-to-markdown`,
`canvas-markdown-roundtrip:markdown-to-canvas`, and
`canvas-markdown-roundtrip:convert-current-file`. No default hotkeys are
assigned, so they cannot clash with yours.

## What the Markdown looks like

````markdown
# Canvas notes

> [!canvas-group] Research
> [Product](#product) · [Alpha](#alpha) · [A card heading](#a-card-heading)

## Product

> [!canvas-card]
> Product
>
> A short introduction.

- → [Alpha](#alpha) — explains
- → [A card heading](#a-card-heading)

## Alpha

Alpha’s body stays ordinary Markdown, with **bold**, lists, code, and tables.

## A card heading

> [!canvas-card]
> # A card heading
>
> - list item
> - second item
````

The generated output has no synthetic ids, no coordinates, no empty marker
lines, and no plugin banner. The only structural callouts are visible standard
Markdown: `canvas-group` for group membership and `canvas-card` / `canvas-file`
/ `canvas-link` for literal card content. Connections are normal Markdown
links. See [the format specification](docs/FORMAT.md) for the complete rules,
including how heading levels inside cards are kept verbatim and how section
order survives backwards links.

## Settings

All settings are available in *Settings → Canvas Markdown Roundtrip*, with
searchable declarative definitions in Obsidian 1.13+.

| Setting | Default | Purpose |
| --- | --- | --- |
| Show document title | On | Add an H1 from the filename unless it repeats a section title. |
| Include connections | On | Put outgoing Canvas connections below their source section as links. |
| Preview before converting | On | Review the exact output and target first. |
| Open after converting | On | Open the new file in a tab. |
| Card width | 420 px | Width of Canvases generated from Markdown. |
| Horizontal / vertical spacing | 96 / 48 px | Spacing in the generated layered layout. |
| Maximum grid columns | 3 | Columns for cards without connections. |
| Preserve exact round trips | On | Store the hidden `.canvas-markdown-roundtrip/` snapshot pair. |

## Privacy and permissions

The plugin only uses Obsidian's vault APIs and files inside the current vault.
It makes no requests, collects no analytics, has no ads, and has no accounts.
The hidden round-trip folder is local vault data; if you commit your vault to
Git it may be included unless you ignore `.canvas-markdown-roundtrip/`. See
[PRIVACY.md](PRIVACY.md).

## Compatibility and honest limits

- JSON Canvas 1.0: text, file, link, and group nodes; labelled edges; colors.
- Obsidian 1.13.0+ (tested on 1.15.1, installer 1.15.1).
- Clean Markdown is a readable projection, not a full byte archive of cosmetic
  style. Without the optional snapshot, exact positions/colors and edges that
  touch a group are not represented; those cases are explained in warnings or
  the format document.
- Nested/overlapping group geometry is best effort without a snapshot. With a
  snapshot, the original pair is restored exactly.
- The optional snapshot preserves YAML frontmatter and an H1 that differs from
  the file name. A Markdown-to-Canvas conversion with snapshots disabled cannot
  store those in native Canvas fields.
- Obsidian can rewrite JSON formatting and file-node dimensions when it opens a
  Canvas. Round-trip matching treats those specific normalizations as unchanged.

## Verification

This repository is developed evidence-first. The current build is checked by:

- TypeScript type checking and ESLint with Obsidian's recommended rules;
- **45 automated Vitest checks**: unit, service-state, property-style random
  maps, clean-output, and fixed-point round-trip tests;
- **57 assertions in a real Obsidian 1.15.1 window**, driven through Obsidian's
  official CLI: preview modal, confirm/replace/cancel states, real link-click
  navigation, exact snapshot restore, hidden state, generated Canvas rendering,
  native canvas-card rendering for card-local Markdown, and zero captured
  JavaScript errors;
- a read-only pass over **10 real vault Canvas files** (424 nodes, 414 edges, 1
  group): 10/10 valid generated Canvases, 10/10 canonical idempotent round
  trips, 10/10 clean outputs, every content payload preserved, originals
  unchanged.

See [docs/VALIDATION.md](docs/VALIDATION.md) for commands, counts, and the full
evidence trail. The screenshots in this README come from the real application.

## Development

```bash
npm install
npm run check          # lint + 45 tests + type-check + production bundle
npm run build          # main.js (bundled; not committed)
npm run prepare:test-vault
# With test-vault open in Obsidian and its official CLI enabled:
npm run test:obsidian
# Optional read-only check against another vault:
npm run validate:vault -- /path/to/vault
```

`test-vault/` and `artifacts/` are generated and gitignored. The test vault is
synthetic and contains no personal data.

Key directories:

```text
src/core/      pure Canvas ↔ Markdown conversion, layout, validation
src/           Obsidian plugin entry, settings, preview modal, state store
tests/         Vitest suites, mocks, synthetic E2E fixture vault
scripts/       test-vault preparation, Obsidian E2E, real-vault validation
docs/          format rules, validation evidence, release/submission notes
```

## Release status

`0.2.0` is listed in the official Obsidian Community directory and has passed
the automated review (Health: Excellent, Review: Passed). The GitHub release is
published with verified `main.js`, `manifest.json`, and `styles.css` assets; the
repository is public under the MIT license. See the
[community listing](https://community.obsidian.md/plugins/canvas-markdown-roundtrip)
and [release checklist](docs/SUBMISSION.md).

## Support this project

Canvas Markdown Roundtrip is free and local-only. If it saves you time, you can
optionally buy the author a coffee. Donations do not unlock any features.

### WeChat Pay

<img src="docs/images/donate-wechat.jpg" alt="WeChat Pay QR code" width="200" />

### Alipay

<img src="docs/images/donate-alipay.jpg" alt="Alipay QR code" width="200" />

Scan the code with the matching app. The payment recipient is shown by the app
before you confirm.

## License

[MIT](LICENSE) © 2026 jionyeahgithub.
