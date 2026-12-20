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

> [!canvas-card]
> ## Markdown that belongs to this card
>
> Body with **formatting**, a list, and a literal `- → [link](#target)` line:
>
> - one
> - two

- → [Another section](#another-section) — edge label

## Another section

Body.

## diagram.png

> [!canvas-file]
> ![[assets/diagram.png]]
```

### Document title

- An H1 is synthesized from the file basename when `Show document title` is on.
- If a section title is the same after Unicode normalization, case folding and
  punctuation/space removal, the H1 is omitted to avoid a duplicate heading.
- A leading H1 in an input Markdown document is treated as the document title,
  not as a card. A Canvas supplies its name from the file name.

### Sections = cards

- Every H2 heading in a generated document is a structural **card label**.
  Labels are used for navigation links and anchors; they are not automatically
  part of the card's text. Generated documents use H2 consistently.
- Headings inside fenced code blocks, blockquotes, lists, and other non-top-level
  Markdown never start a card.
- Content before the first section becomes an introductory text card.
- Section titles that repeat get human-readable suffixes (`Notes`, `Notes (2)`,
  …). When an exact source title cannot be renamed without changing text, the
  card uses the explicit `canvas-card` form below and its label receives the
  suffix.

### Card-local Markdown is not document structure

Obsidian text cards store ordinary Markdown. Turning that Markdown into document
headings would shift heading levels and make card text collide with section
structure, so version 0.2.0 uses an explicit, visible container. All of these
forms are supported by the same round trip:

**1. Short plain-text labels.** A single-line, single-paragraph plain-text card
of at most 32 characters uses the section heading itself:

```markdown
## Alpha
```

On the way back, a heading-only section becomes the heading's inline source, so
the Canvas text is exactly `Alpha` again. Inline formatting, links, HTML-like
text, or Obsidian syntax (`[[…]]`, `%%…%%`, `==…==`) skip this shorthand.

**2. An existing H2 section.** When the whole card text is already exactly one
`##` section (one H2 followed by its body), it is emitted verbatim, including
its original body and any deeper headings. Heading levels inside that text are
never shifted:

```markdown
## Already an H2

Body **with emphasis**.
```

This keeps ordinary Markdown outlines — and existing Canvas cards that already
look like H2 sections — readable and round-trippable.

**3. The explicit `canvas-card` container.** Everything else is a generated
label followed by an Obsidian callout whose content is the card's exact
Markdown:

````markdown
## A heading inside the card

> [!canvas-card]
> # A heading inside the card
>
> - item one
> - item two
> - → [not a connection](#not-a-connection)
>
> ```ts
> const stillCode = true;
> ```
````

- The first `##` line is the deterministic navigation label (repeated labels
  receive ` (2)`, ` (3)`, …). It is not added to the restored Canvas text.
- Every line after `> [!canvas-card]` is literal card content. Its headings keep
  their original levels; lists, tables, blockquotes, code fences, links, inline
  math, HTML-looking text, and connection-looking lines stay exactly where the
  author put them. Embedded `canvas-card` markers are literally content.
- Leading/trailing spaces and blank lines inside the quoted content are
  preserved. Line endings are normalized to LF for this clean representation;
  the optional exact snapshot retains the original CRLF bytes.
- If the card is not a short plain label and not an existing H2 section, its
  label is derived from the first heading, first list item, code language, the
  first quote line, or a natural clause; the label is cosmetic navigation text,
  never the source of truth for the card body.

### File and link nodes

File and link nodes use distinct visible containers so literal lookalike text
is never silently reclassified:

```markdown
## diagram.png

> [!canvas-file]
> ![[assets/diagram.png]]

## jsoncanvas.org

> [!canvas-link]
> <https://jsoncanvas.org>
```

A plain Markdown section such as `## diagram.png` containing only
`![[assets/diagram.png]]`, or a literal `![[…]]` in a Canvas text card, stays a
text card. Only the explicit `canvas-file` / `canvas-link` containers restore
file/link nodes. Malformed containers revert to ordinary text with an
`invalid-card-container` warning. A file node may include a `#subpath`; the
file label is only a label and may be renamed without losing the node.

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
- Connection lines are the **last contiguous top-level bullet block** of a
  section, outside any card callout. A hand-authored link line is recognized
  only in that generated shape (`- → [text](#anchor)` or `- → [[#heading]]`,
  label after ` — `). A literal line of that shape inside a Canvas text card is
  quoted inside its `canvas-card` container and never becomes an edge.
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
  "signature": "{\"format\":2,\"showDocumentTitle\":true,…}",
  "updatedAt": "2026-12-20T…"
}
```

- If the source side still matches its stored snapshot and conversion settings
  did not change, the other side is restored from the exact stored text.
- The signature includes the clean format version. Version 0.2.0 uses format 2
  (visible `canvas-card` / `canvas-file` / `canvas-link` containers); a snapshot
  restored from the 0.1.0 clean format is ignored once so the improved encoding
  can be generated. The sidecar file structure itself is still `version: 1`.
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
