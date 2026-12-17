# AGENTS.md

Minimal Pi extension: framed code blocks with a clickable `[copy]` button. Single file: `extensions/codebox.ts`.

## Principles

- **Keep it minimal.** One file, no runtime dependencies, no settings. Reject language-specific or nice-to-have features; prefer the smallest change that keeps the core promise.
- **Core promise: copy the exact code.** Raw source text, including tabs. Never the box, the indent, or wrap line breaks.
- **Reuse Pi.** Use `@earendil-works/pi-tui` / `pi-coding-agent` exports (`Marked`, `wrapTextWithAnsi`, `visibleWidth`, `stripTerminalSequences`, `copyToClipboard`) instead of hand-rolled code.
- **Theme colors only.** Style via the Markdown theme (`codeBlockBorder`, `link`, `highlightCode`, `codeBlock`); no hard-coded colors.

## How it works

- Patches private `Markdown.prototype.renderToken` (code tokens) and adds `handleMouse`. Patched once per process under `Symbol.for("codebox")`; `/reload` only swaps `slot.onToken` / `slot.onMouse`, so wrappers never stack.
- Block number `#n` = position of the block in the component's text (`stateOf` lexes `md.text`). A click reads `#n [copy]` from the clicked rendered line and copies `raw[n-1]` — no hidden markers or row bookkeeping.
- Pi expands tabs to 3 spaces before parsing, so `shown` (expanded, for matching rendered tokens) and `raw` (copied) are kept separately.
- Mouse clicks only reach components in fullscreen `tuiMode` (Pi's default); `/copy-code [n]` is the keyboard path.

## Verify changes

No test suite or build step (Pi loads TS directly). Smoke-test with bun against the globally installed Pi packages:

```bash
mkdir -p /tmp/cbt/node_modules/@earendil-works
G=~/.bun/install/global/node_modules/@earendil-works   # wherever Pi is installed
ln -sfn "$G/pi-tui" "$G/pi-coding-agent" /tmp/cbt/node_modules/@earendil-works/
cp extensions/codebox.ts /tmp/cbt/
```

Then a script that calls `initTheme("dark", false)`, renders a `Markdown` with `getMarkdownTheme()` inside a `Container`, and sends a `{ type: "click", button: "left", x, y, width, height }` event to `container.handleMouse` on the `[copy]` cell; check `pbpaste`. Cover: wrapped long lines, tabs, nested list blocks, narrow widths (every line must have `visibleWidth === width`), and `/reload` (call the factory twice).

Finally `/reload` in a real Pi session and click a button.
