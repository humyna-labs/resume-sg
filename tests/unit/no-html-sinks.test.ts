// resume-sg#84 criterion 8 (owner, fourth message): a source scan instead of an ESLint rule. Every src/**/*.ts and
// src/**/*.tsx file is read; a raw HTML sink, eval or new Function fails the test with the file and the line.
// The counter-example runs the scanner on sample text, so a broken scanner cannot pass silently.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface Hit {
  line: number;
  rule: string;
}

const RULES: [string, RegExp][] = [
  ["innerHTML assignment", /\.\s*innerHTML\s*\+?=(?!=)/],
  ["outerHTML assignment", /\.\s*outerHTML\s*\+?=(?!=)/],
  ["innerHTML assignment by name", /\[\s*["'`]innerHTML["'`]\s*\]\s*\+?=(?!=)/],
  ["outerHTML assignment by name", /\[\s*["'`]outerHTML["'`]\s*\]\s*\+?=(?!=)/],
  ["insertAdjacentHTML", /insertAdjacentHTML\s*\(/],
  ["document.write", /document\s*\.\s*write(ln)?\s*\(/],
  ["eval", /\beval\s*\(/],
  ["new Function", /\bnew\s+Function\s*\(/],
  ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
];

/** The banned forms found in a text, with their 1-based line. */
export function scan(text: string): Hit[] {
  const hits: Hit[] = [];
  text.split(/\r?\n/).forEach((l, i) => {
    for (const [rule, re] of RULES) if (re.test(l)) hits.push({ line: i + 1, rule });
  });
  return hits;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe("criterion 8: no raw HTML sink, eval or new Function in src/", () => {
  it("scans a real set of files", () => {
    expect(sourceFiles("src").length).toBeGreaterThan(20);
  });
  it("no file of src/**/*.{ts,tsx} holds a banned form", () => {
    const found: string[] = [];
    for (const f of sourceFiles("src")) {
      for (const h of scan(readFileSync(f, "utf8"))) found.push(`${f}:${h.line} ${h.rule}`);
    }
    expect(found, found.join("\n")).toEqual([]);
  });
});

describe("criterion 8: the scanner finds each banned form (counter-example)", () => {
  const bad: [string, string][] = [
    ["el.innerHTML = x;", "innerHTML assignment"],
    ["el.innerHTML += x;", "innerHTML assignment"],
    ["el . innerHTML  =  x;", "innerHTML assignment"],
    ["el.outerHTML = x;", "outerHTML assignment"],
    ["el.outerHTML += x;", "outerHTML assignment"],
    ['el["innerHTML"] = x;', "innerHTML assignment by name"],
    ["el.insertAdjacentHTML('beforeend', x);", "insertAdjacentHTML"],
    ["el.insertAdjacentHTML ('beforeend', x);", "insertAdjacentHTML"],
    ["document.write(x);", "document.write"],
    ["document.writeln(x);", "document.write"],
    ["document . write (x);", "document.write"],
    ["const r = eval(code);", "eval"],
    ["window.eval(code);", "eval"],
    ["eval (code);", "eval"],
    ["const f = new Function('a', 'return a');", "new Function"],
    ["new  Function ('a')", "new Function"],
    ["<div dangerouslySetInnerHTML={{ __html: x }} />", "dangerouslySetInnerHTML"],
    ["<div dangerouslySetInnerHTML = {h} />", "dangerouslySetInnerHTML"],
  ];
  it.each(bad)("%s is reported", (code, rule) => {
    const hits = scan(code);
    expect(hits.map((h) => h.rule)).toContain(rule);
    expect(hits[0]?.line).toBe(1);
  });
  it("the line number is the line of the hit", () => {
    const hits = scan(["const a = 1;", "// fine", "el.innerHTML = a;", "", "eval(b);"].join("\n"));
    expect(hits).toEqual([
      { line: 3, rule: "innerHTML assignment" },
      { line: 5, rule: "eval" },
    ]);
  });
  it.each(["const r = retrieval(x);", "if (a.innerHTML === b) {}", "if (a.innerHTML !== b) {}", "const h = el.innerHTML;", "onConfirm();", "const medieval = 1;", "x.evaluate(y);", "const F = Function;", "el.textContent = x;", "document.title = x;", "document.writer = 1;"])(
    "the safe text %s gives no hit",
    (code) => {
      expect(scan(code)).toEqual([]);
    },
  );
});
