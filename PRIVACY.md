# Privacy

Canvas Markdown Roundtrip is a local-only plugin.

- It makes no network requests.
- It contains no telemetry, analytics, advertising, or accounts.
- It reads only the Canvas and Markdown files involved in a conversion and
  Obsidian's local vault metadata.
- Converted text is written only inside your vault.
- The optional lossless round-trip file is stored in the hidden
  `.canvas-markdown-roundtrip/` folder inside the same vault. It never leaves
  the vault unless you choose to sync or commit that folder yourself.

The README contains optional WeChat Pay and Alipay QR codes. They are plain
documentation images: the plugin does not open payment pages, process payments,
or send any data to those services. A payment happens only if you scan a code
in your own payment app. The `fundingUrl` manifest entries link to those README
subsections, not to a runtime service.

There are no third-party services used by the plugin to disclose.
