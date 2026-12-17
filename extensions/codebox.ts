/**
 * codebox — framed code blocks with a clickable [copy] button for Pi.
 *
 *   ─ bash ───────────────────────── #1 [copy] ─
 *     echo hello
 *   ────────────────────────────────────────────
 *
 * Click [copy] (fullscreen mode) or run `/copy-code [n]` (default: last block of the last reply).
 */
import { copyToClipboard, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Marked, Markdown, stripTerminalSequences, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

const BUTTON = /#(\d+) \[(?:copy|copied ✓)\]/;
const lexer = new Marked();

function lex(markdown: string): string[] {
  const out: string[] = [];
  lexer.walkTokens(lexer.lexer(markdown), (t) => {
    if (t.type === "code") out.push(t.text);
  });
  return out;
}

/**
 * Code blocks in document order. `shown` matches what Pi renders (it expands tabs to 3 spaces before parsing);
 * `raw` is the exact source text we copy. If tabs change how the markdown parses, fall back to `shown`.
 */
function codeBlocks(markdown: string) {
  const shown = lex(markdown.replace(/\t/g, "   "));
  const raw = lex(markdown);
  return { shown, raw: raw.length === shown.length ? raw : [...shown] };
}

/** Per Markdown component: its code blocks and which ones were copied. */
const states = new WeakMap<object, { text: string; shown: string[]; raw: string[]; copied: Set<number> }>();
function stateOf(md: any) {
  let s = states.get(md);
  if (s?.text !== md.text) states.set(md, (s = { text: md.text, ...codeBlocks(md.text ?? ""), copied: s?.copied ?? new Set() }));
  return s!;
}

/** `─ lang ──────── button ─`, with the button styled separately so it can stand out. */
function rule(width: number, border: (s: string) => string, left = "", button = "", style = border): string {
  const r = button ? ` ${button} ─` : "";
  const max = width - visibleWidth(r) - 5; // room for "─ ", " " and a dash
  const l = left ? `─ ${left.length > max ? left.slice(0, Math.max(0, max - 1)) + "…" : left} ` : "";
  const line = border(l + "─".repeat(Math.max(1, width - visibleWidth(l) - visibleWidth(r))));
  return button ? line + border(" ") + style(button) + border(" ─") : line;
}

export default function codebox(pi: ExtensionAPI) {
  // Patch Markdown once; /reload only swaps the handlers so wrappers never stack.
  const proto = Markdown.prototype as any;
  const slot = (proto[Symbol.for("codebox")] ??= (() => {
    const s: any = { renderToken: proto.renderToken };
    proto.renderToken = function (...a: any[]) { return (s.onToken ?? s.renderToken).apply(this, a); };
    proto.handleMouse = function (...a: any[]) { return s.onMouse?.apply(this, a); };
    return s;
  })());

  slot.onToken = function (this: any, token: any, width: number, next?: string, ...rest: any[]) {
    if (token?.type !== "code" || width < 16) return slot.renderToken.call(this, token, width, next, ...rest);
    const theme = this.theme;
    const lang = String(token.lang ?? "").split(/\s+/)[0];
    const s = stateOf(this);
    let n = s.shown.indexOf(token.text) + 1;
    if (!n) n = (s.raw.push(token.text), s.shown.push(token.text)); // text changed by another transformer
    const body = theme.highlightCode?.(token.text, lang || undefined) ?? token.text.split("\n").map(theme.codeBlock);
    const lines = [
      rule(width, theme.codeBlockBorder, lang, `#${n} ${s.copied.has(n) ? "[copied ✓]" : "[copy]"}`, theme.link),
      ...body.flatMap((l: string) => wrapTextWithAnsi(l, width - 2).map((w) => "  " + w)),
      rule(width, theme.codeBlockBorder),
    ];
    if (next && next !== "space") lines.push("");
    return lines;
  };

  slot.onMouse = function (this: any, e: any) {
    if (e.type !== "click" || e.button !== "left") return;
    const line = stripTerminalSequences(this.render(e.width)[e.y] ?? "");
    const m = BUTTON.exec(line);
    if (!m) return;
    const start = visibleWidth(line.slice(0, m.index));
    if (e.x < start || e.x >= start + visibleWidth(m[0])) return;
    const s = stateOf(this);
    const n = Number(m[1]);
    if (s.raw[n - 1] === undefined) return;
    s.copied.add(n);
    this.invalidate();
    copyToClipboard(s.raw[n - 1]).catch(() => { s.copied.delete(n); this.invalidate(); });
    return { handled: true };
  };

  pi.on("session_shutdown", () => { slot.onToken = slot.onMouse = undefined; });

  pi.registerCommand("copy-code", {
    description: "Copy a code block from the last reply: /copy-code [n] (default: last)",
    handler: async (args, ctx) => {
      const msg: any = ctx.sessionManager.getBranch().findLast((e: any) =>
        e.type === "message" && e.message.role === "assistant" && e.message.content.some((p: any) => p.type === "text" && p.text.trim()));
      const text = msg?.message.content.filter((p: any) => p.type === "text").map((p: any) => p.text).join("\n\n") ?? "";
      const blocks = codeBlocks(text).raw;
      const n = args.trim() ? Number(args) : blocks.length;
      if (!blocks[n - 1]) return ctx.ui.notify(blocks.length ? `Pick 1–${blocks.length}` : "No code blocks in the last reply", "warning");
      await copyToClipboard(blocks[n - 1]);
      ctx.ui.notify(`Copied block #${n}`, "info");
    },
  });
}
