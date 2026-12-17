# pi-codebox

Minimal [Pi](https://pi.dev) extension that frames code blocks and adds a one-click `[copy]` button: no indents, no wrapped line breaks, just the exact code.

```
 ─ bash ───────────────────────────── #1 [copy] ─
   docker run --rm -it -v "$PWD":/work -w /work
   node:22 bash -lc 'npm ci && npm test'
 ────────────────────────────────────────────────
```

## Install

```bash
pi install npm:pi-codebox
# or from GitHub
pi install git:github.com/bamartos/pi-codebox
```

Or try it without installing:

```bash
pi -e /path/to/pi-codebox/extensions/codebox.ts
```

## Usage

- **Click `[copy]`** on any code block. It turns into `[copied ✓]`. Requires Pi's fullscreen mode (the default `tuiMode`).
- **`/copy-code [n]`** copies block `n` from the last assistant reply, or the last block if `n` is omitted. Works in any TUI mode.

The copied text is the raw code: original newlines, indentation and tabs (so Makefiles and `<<-` heredocs work), without the box, the indent, or the line breaks added by wrapping.

## Notes

- Code blocks have no side borders, so drag-selecting still works.
- Pi has no public hook for code-block rendering, so this patches the private `Markdown.prototype.renderToken`. A Pi update may break it.
- Use one code-block renderer extension at a time.
- Tested with Pi 1.10.0.

## License

MIT
