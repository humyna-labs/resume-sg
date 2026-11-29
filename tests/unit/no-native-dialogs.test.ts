// resume-sg#87 (ui-dialogs, brief v10.1 part B; owner 2026-11-29 replaces the eslint rule with this test):
// no file under src/ calls window.confirm(, window.alert(, window.prompt( or a bare confirm(, alert(, prompt(.
// A bare call is not preceded by a letter, digit, _, $ or "." (so onConfirm(, showAlert(, x.prompt( are no hits);
// whitespace before "(" is allowed. The counter-example runs the scanner on sample text.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const BANNED = /(?:\bwindow\s*\.\s*(?:confirm|alert|prompt)\s*\(|(?<![A-Za-z0-9_$.])(?:confirm|alert|prompt)\s*\()/g;

/** One hit per banned call, with its 1-based line. */
export function scan(text: string): { line: number; text: string }[] {
  const hits: { line: number; text: string }[] = [];
  text.split("\n").forEach((l, i) => {
    BANNED.lastIndex = 0;
    for (let m = BANNED.exec(l); m; m = BANNED.exec(l)) hits.push({ line: i + 1, text: m[0] });
  });
  return hits;
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe("criterion: no native dialogs in src/", () => {
  it("no .ts or .tsx file under src/ calls window.confirm, window.alert, window.prompt, confirm, alert or prompt", () => {
    const hits: string[] = [];
    for (const f of walk("src").filter((x) => /\.(ts|tsx)$/.test(x))) {
      for (const h of scan(readFileSync(f, "utf8"))) hits.push(`${f}:${h.line} ${h.text}`);
    }
    expect(hits).toEqual([]);
  });
});

describe("the scanner (counter-example on sample text)", () => {
  const SAMPLE = [
    "const a = window.confirm('x');", //            1 hit
    "window.alert('x');", //                        2 hit
    "const b = window . prompt ('x');", //          3 hit (spaces)
    "if (confirm('x')) go();", //                   4 hit
    "alert ('x');", //                             5 hit (space before the paren)
    "const c = prompt('x');", //                   6 hit
    "  confirm(\"x\");", //                         7 hit
    "onConfirm(x);", //                            8 safe
    "showAlert(x);", //                            9 safe
    "x.prompt(y);", //                            10 safe
    "setConfirming(true);", //                    11 safe
    "const $alert = 1; $alert(2);", //            12 safe
    "my_prompt(3); confirmed(4);", //             13 safe
  ].join("\n");
  it("reports each banned form with its line", () => {
    expect(scan(SAMPLE).map((h) => h.line)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("gives no hit for the safe forms", () => {
    expect(scan(SAMPLE.split("\n").slice(7).join("\n"))).toEqual([]);
  });
  it("reports two calls on one line twice", () => {
    expect(scan("confirm(1) && window.alert(2)")).toHaveLength(2);
  });
});
