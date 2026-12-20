# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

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
