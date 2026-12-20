# Clean Markdown profile

This document describes the exact shape produced by **Canvas → Markdown** and
understood by **Markdown → Canvas**. It is intentionally ordinary Markdown:
no HTML comments, no base64 payloads, no generated node ids in the document,
and no frontmatter added behind your back.

## Document shape

```markdown
# Document title

> [!canvas-group] Group label
> [Member A](#member-a) · [Member B](#member-b)

## Section title

Section body, kept as ordinary Markdown.

- → [Another section](#another-section) — edge label

## Another section

Body.
```

### Document title

- An H1 is synthesized from the file basename when `Show document title` is on.
- If a section title is the same after Unicode normalization, case folding and
  punctuation/space removal, the H1 is omitted to avoid a duplicate heading.
- A leading H1 in an input Markdown document is treated as the document title,
  not as a card. A Canvas supplies its name from the file name.

### Sections = cards

- Every heading at the shallowest non-title heading level starts a card.
  Generated documents use H2 consistently, even when the input note used H3
  for its sections.
- Headings inside fenced code blocks, blockquotes, lists, and other non-top-level
  Markdown never start a card.
- Content before the first section becomes an introductory text card.
- Deeper headings stay inside their card. During Canvas → Markdown they are
  shifted below the generated H2: at least H3, preserving relative depth up to
  H6. Thus a card's own subheading does not become a new card on the way back.
- Section titles that repeat get human-readable suffixes (`Notes`, `Notes (2)`,
  …). They are also made distinct from headings inside card bodies.

### Section bodies

- The first heading of a Canvas text node, when present, is promoted to the
  section heading rather than repeated in the body.
- A short single-line node is just a section heading.
- A longer paragraph gets a short natural clause as its heading (for example up
  to a Chinese colon/comma or an English sentence boundary), while the complete
  paragraph stays untouched in the body. This avoids 100-character headings and
  avoids mid-sentence truncation.
- Lists, code blocks, quotes, tables, formulas, callouts, wiki links, and other
  rich Markdown are kept as written; fenced code is never parsed as headings or
  connection metadata.

### Connections

Generated connections are ordinary, clickable Markdown links at the end of
their source section:

```markdown
- → [Target](#target) — optional label
```

- The anchor is a GitHub-Flavored-Markdown slug. It works in standard Markdown
  renderers and stays readable in raw text.
- Exactly at render time, the plugin maps that slug back to the real heading
  text in memory so Obsidian's own same-note heading navigation recognizes it
  in Reading view and Live Preview. The file on disk is not modified.
- Edge labels are collapsed to one line. Duplicate edges remain duplicate lines.
- Connection lines are the **last contiguous bullet block** of a section. A
  hand-authored link line is recognized only in that generated shape
  (`- → [text](#anchor)` or `- → [[#heading]]`, label after ` — `).
- Unresolved connection lines are put back into the section body with a warning
  instead of being silently discarded.
- `Include connections` can be turned off. The relationships are then omitted
  from Markdown; lossless snapshots, if enabled, still know the previous pair.

### Groups

Canvas groups are emitted near the top as an Obsidian callout:

```markdown
> [!canvas-group] The story
> [Alpha](#alpha) · [Beta](#beta)
```

- The body is a list of links to member sections, which makes membership
  explicit instead of hoping layout luck preserves it.
- Each card belongs to the smallest group containing its center (so nested
  groups are not double-counted in the visible membership list).
- `Canvas layout` lays each group out as a compact cluster. Therefore going back
  to Markdown does not accidentally pull unrelated nearby cards into the group.
- Exact overlapping/nested geometry is retained by lossless round-trip data.
  Without that state, nested groups are best-effort.

### File and link nodes

```markdown
## diagram.png

![[assets/diagram.png]]

## jsoncanvas.org

<https://jsoncanvas.org>
```

- A file node becomes a normal Obsidian embed. Its generated heading is the
  file basename.
- A link node becomes a normal autolink. Its generated heading is the hostname
  (without `www.`), or a shortened URL when there is no hostname.
- On the way back, a section becomes a file/link node only when its entire body
  is that single embed/autolink **and** its heading is the matching generated
  title (optionally with the duplicate suffix). If a user gives a section a
  custom heading over an embed, it remains a text card so the heading is not
  lost.

### Source order

Reading order for an existing Canvas is a deterministic depth-first walk from
its root nodes following outgoing edges in file order. A Canvas created from
Markdown also stores its source section order invisibly at the top level:

```json
"canvasMarkdownRoundtrip": {
  "version": 1,
  "order": ["n000000000000001", "n000000000000002"]
}
```

This matters when a Markdown document contains a link that points backwards:
layout may follow the arrow for a nice picture, while Markdown round-trips keep
the document's original section order. Obsidian preserves this extra top-level
JSON Canvas extension field; it is invisible in the Canvas view.

### Automatic Canvas layout

- Unconnected cards form a reading-order grid.
- Connected cards form a left-to-right layered map from their roots.
- Groups are laid out as compact linked clusters before their cluster boxes are
  arranged with the rest of the map. Group boxes therefore contain only their
  own members.
- Cards have a deterministic estimated height, configurable width, and integer
  geometry. Edge sides are chosen from relative position.
- Node, edge and group ids are deterministic within the created file. No random
  ids make diffs noisy.

## Exact round trips (optional)

With **Preserve exact round trips** enabled (default), the plugin stores the last
exact paired texts in:

```text
<vault>/.canvas-markdown-roundtrip/<relative-stem>.json
```

For `projects/map.md` and `projects/map.canvas`, the shared file is
`projects/map.json` inside that hidden folder.

Each state file has this shape:

```json
{
  "version": 1,
  "markdown": "…exact text…",
  "canvas": "{…exact JSON text…}",
  "signature": "{\"showDocumentTitle\":true,…}",
  "updatedAt": "2026-12-20T…"
}
```

- If the source side still matches its stored snapshot and conversion settings
  did not change, the other side is restored from the exact stored text.
- Markdown comparison tolerates only line-ending and trailing-whitespace
  normalization. Canvas comparison interprets JSON so whitespace/key order do
  not matter, and ignores Obsidian's automatic width/height adjustments on file
  and link nodes. Moving, adding, deleting, editing, or reconnecting a card will
  invalidate the snapshot.
- If state is missing, disabled, stale, or corrupt, conversion falls back to the
  clean deterministic rules above. No user content is placed in HTML comments
  to make this work.
- The state folder is hidden from Obsidian's file explorer. It can be disabled
  at any time; the next successful conversion then removes that pair's state.
- Renaming a Markdown or Canvas file moves its state file with Obsidian's rename
  event when possible.

## Loss model

The generated Markdown is a readable, deterministic document—not a byte-for-byte
archive of every cosmetic Canvas field. Without usable lossless state:

- colors, exact card positions/sizes, free-floating edge anchor choices, custom
  shapes, and unknown third-party extension fields are not written into the
  clean Markdown;
- edges touching a group are not representable in the profile and produce a
  warning; with valid state they are restored;
- unsupported node types are skipped with a warning, never guessed at;
- YAML frontmatter is never stuffed into a Canvas card. Its warning explains
  that lossless state is the return path; edited outlines can be converted back
  to Canvas, but structural Markdown metadata has no native Canvas equivalent.
- Obsidian itself may normalize JSON whitespace and file-node dimensions after
  opening a Canvas. That is an app behaviour; the plugin's snapshot matching
  treats those specific normalizations as unchanged.
