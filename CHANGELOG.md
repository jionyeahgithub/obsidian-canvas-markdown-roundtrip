# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-20

### Added

- Visible `canvas-card` containers for Canvas text cards whose Markdown cannot
  be represented safely as a plain H2 section.
- Explicit `canvas-file` and `canvas-link` containers for file and link nodes.
- `invalid-card-container` warning with safe text fallback for malformed file
  or link containers.
- Optional WeChat Pay and Alipay coffee-tip QR codes in both READMEs, linked
  through `fundingUrl` in the plugin manifest.

### Fixed

- Markdown inside Canvas text cards keeps its original heading levels and
  block structure; it is no longer shifted, promoted, or flattened.
- Short inline-formatted text, duplicate-title cards, leading/trailing spaces,
  literal connection-looking lines, embed-looking text, and autolink-looking
  text all round-trip exactly without relying on a snapshot.
- Plain Markdown sections containing only an embed or autolink are no longer
  silently converted into file/link nodes.
- The snapshot signature includes format version 2, invalidating stale 0.1.0
  clean-format caches once after upgrading.

### Verification

- 45 Vitest checks, 57 real Obsidian E2E assertions, and a read-only pass over
  10 real vault Canvases (424 nodes, 414 edges): all content payloads preserved.

## [0.1.0] - 2026-12-20

### Added

- Canvas → Markdown conversion with readable H2 sections, smart titles,
  synthesized document titles, file embeds, URL autolinks, group callouts,
  labelled connections, and GitHub-compatible fragment links.
- Markdown → Canvas conversion with deterministic layered layout, cluster-aware
  group boxes, readable card sizing, file-link detection, frontmatter warnings,
  and preserved section order.
- Two commands, a ribbon action, and a file context-menu action, plus a preview
  modal with target warning, conversion stats, and explicit overwrite button.
- In-memory Obsidian anchor bridge: generated links remain portable Markdown
  anchors in the file and navigate natively in Obsidian reading view.
- Optional byte-exact round-trip snapshots in the hidden
  `.canvas-markdown-roundtrip/` folder, plus semantic snapshot matching after
  Obsidian's own Canvas normalization.
- Bilingual UI (English and Simplified Chinese), settings for conversion and
  layout, and no-network, no-telemetry implementation.
- Unit, property-style, service-state, production-build, real-vault, and real
  Obsidian end-to-end verification scripts.
- GitHub Actions release publishing, verified public release assets, public
  GitHub repository, and a live Obsidian Community listing that passed its
  automated review (Health: Excellent).
