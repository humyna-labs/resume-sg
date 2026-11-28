// resume-sg#76 criteria 1 and 5 (static): the state classes `match-evidence`, `match-partial` and `match-missing` are styled with the
// existing ok / warn colours (missing = the red of findings), partial is a third colour, every item has a state-coloured left bar,
// and text on its background reaches 4.5:1 in light mode (and in dark mode wherever the CSS defines dark token values).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".css")) out.push(p);
  }
  return out;
};
const FILES = walk("src").filter((f) => !f.startsWith(join("src", "templates")));

interface Rule {
  selector: string;
  decls: Map<string, string>;
  dark: boolean;
}
/** A small CSS reader: rules with their at-rule context; `dark` is true inside a dark colour-scheme media query or a dark theme selector. */
function parse(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const stack: string[] = [];
  let buf = "";
  let body: string | null = null;
  for (const ch of text) {
    if (ch === "{") {
      stack.push(buf.trim());
      buf = "";
      body = "";
    } else if (ch === "}") {
      const sel = stack.pop() ?? "";
      if (body !== null && !sel.startsWith("@")) {
        const decls = new Map<string, string>();
        for (const d of body.split(";")) {
          const i = d.indexOf(":");
          if (i > 0) decls.set(d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim());
        }
        const inDark = stack.some((s) => /prefers-color-scheme\s*:\s*dark/.test(s));
        rules.push({ selector: sel, decls, dark: inDark || /dark/.test(sel) });
      }
      body = null;
      buf = "";
    } else if (body !== null) body += ch;
    else buf += ch;
  }
  return rules;
}
const RULES = FILES.flatMap((f) => parse(readFileSync(f, "utf8")));

const tokens = (dark: boolean): Map<string, string> => {
  const m = new Map<string, string>();
  for (const r of RULES.filter((x) => /:root|html|body|\[data-theme/.test(x.selector) && !x.dark))
    for (const [k, v] of r.decls) if (k.startsWith("--")) m.set(k, v);
  if (dark) for (const r of RULES.filter((x) => x.dark && /:root|html|body|\[data-theme|\.dark/.test(x.selector))) for (const [k, v] of r.decls) if (k.startsWith("--")) m.set(k, v);
  return m;
};
const hasDark = RULES.some((r) => r.dark && [...r.decls.keys()].some((k) => k.startsWith("--")));

type RGB = [number, number, number];
function toRgb(value: string, tk: Map<string, string>, depth = 0): RGB | null {
  const v = value.trim().replace(/!important/, "").trim();
  const vr = /^var\((--[\w-]+)(?:\s*,\s*(.+))?\)$/.exec(v);
  if (vr) {
    const t = tk.get(vr[1] as string) ?? vr[2];
    return t !== undefined && depth < 6 ? toRgb(t, tk, depth + 1) : null;
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = (hex[1] as string).length === 3 ? (hex[1] as string).split("").map((c) => c + c).join("") : (hex[1] as string);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const fn = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(v);
  if (fn) {
    const a = fn[4] === undefined ? 1 : Number(fn[4]);
    const mix = (c: string) => Math.round(Number(c) * a + 255 * (1 - a));
    return [mix(fn[1] as string), mix(fn[2] as string), mix(fn[3] as string)];
  }
  return null;
}
const lum = ([r, g, b]: RGB) => {
  const f = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const STATUSES = ["evidence", "partial", "missing"] as const;
const mentions = (r: Rule, s: string) => r.selector.split(",").some((sel) => new RegExp(`\\.match-${s}(?![\\w-])`).test(sel));
const forStatus = (s: string) => RULES.filter((r) => !r.dark && mentions(r, s));
const bgOf = (r: Rule) => r.decls.get("background") ?? r.decls.get("background-color");

describe("criteria 1 and 5: the state classes are styled", () => {
  for (const s of STATUSES) {
    it(`match-${s}: has a rule, a colour, and a state-coloured bar on the left`, () => {
      const rules = forStatus(s);
      expect(rules.length, `no CSS rule for .match-${s}`).toBeGreaterThan(0);
      expect(rules.some((r) => r.decls.has("color")), "a text colour").toBe(true);
      expect(
        rules.some((r) => ["border-left", "border-inline-start", "border-left-color", "border-inline-start-color"].some((k) => r.decls.has(k))),
        "a left bar",
      ).toBe(true);
    });
  }
  it("evidence uses the existing --ok colour and missing the existing --warn red; partial uses neither", () => {
    const used = (s: string) => forStatus(s).flatMap((r) => [...r.decls.values()]).join(" ");
    expect(used("evidence")).toContain("var(--ok");
    expect(used("missing")).toContain("var(--warn");
    expect(used("partial")).not.toMatch(/var\(--(ok|warn)(?![\w-])/);
    const light = tokens(false);
    const colourOf = (s: string) => {
      const r = forStatus(s).find((x) => x.decls.has("color"));
      return toRgb(r?.decls.get("color") ?? "", light);
    };
    const [e, p, m] = STATUSES.map(colourOf);
    expect(e && p && m, "colours resolve to rgb").toBeTruthy();
    expect(p).not.toEqual(e);
    expect(p).not.toEqual(m);
  });
  it("text on its background reaches 4.5:1 in light mode, and in dark mode where dark token values exist", () => {
    const modes = hasDark ? [false, true] : [false];
    for (const dark of modes) {
      const tk = tokens(dark);
      const page = toRgb("var(--bg)", tk) as RGB;
      for (const s of STATUSES) {
        expect(forStatus(s).length, `no CSS rule for .match-${s}`).toBeGreaterThan(0);
        for (const r of RULES.filter((x) => (dark || !x.dark) && mentions(x, s))) {
          const fg = r.decls.get("color");
          if (!fg) continue;
          const f = toRgb(fg, tk);
          expect(f, `${r.selector}: colour ${fg} resolves`).not.toBeNull();
          const bgv = bgOf(r);
          const b = bgv ? toRgb(bgv, tk) : page;
          expect(b, `${r.selector}: background ${bgv} resolves`).not.toBeNull();
          expect(contrast(f as RGB, b as RGB), `${r.selector} ${dark ? "dark" : "light"}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
