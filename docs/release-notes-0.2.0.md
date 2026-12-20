## Canvas Markdown Roundtrip 0.2.0

This release fixes Markdown fidelity for Canvas text cards and makes node types
explicit in both directions.

### Fixed

- Canvas text cards no longer have their Markdown reinterpreted as document
  structure. Headings keep their original levels, and lists, quotes, code,
  tables, links, and inline formatting stay literal card content.
- Rich text cards use a visible `canvas-card` callout. Short plain-text labels
  stay simple H2 headings; an existing H2-shaped card remains readable without
  a wrapper.
- Connection-looking lines, embed-looking text, and autolink-looking text
  inside a text card no longer become edges, file nodes, or link nodes.
- File and link nodes now use explicit `canvas-file` / `canvas-link`
  containers. Plain Markdown embeds and autolinks remain text cards.
- Duplicate titles preserve the original text in a uniquely labelled wrapper;
  leading/trailing spaces inside quoted card content are retained.
- The optional snapshot signature now includes format version 2, so a 0.1.0
  clean document is regenerated once with the corrected format.

### Verification

- 45 Vitest checks pass.
- 57 assertions pass in a real Obsidian 1.15.1 window, with zero captured
  JavaScript errors.
- A read-only check of 10 real vault Canvases (424 nodes, 414 edges) passes:
  all generated Canvases are valid, all canonical round trips are idempotent,
  and all 423 content-node payloads (text, file, and link nodes) are preserved
  exactly.

Release assets: `main.js`, `manifest.json`, `styles.css`.

If this release saves you time, you can optionally [buy the author a coffee](https://github.com/jionyeahgithub/obsidian-canvas-markdown-roundtrip#support-this-project) with WeChat Pay or Alipay. Donations never unlock any features.
