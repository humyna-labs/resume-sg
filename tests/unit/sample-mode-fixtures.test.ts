// resume-sg#21 (sample mode) criteria 1 and 7: the shared fixtures of the examples module, the dictionaries and the scope.
// Synthetic data only (the two cases of sample-cases.md).
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { case1Original, case2Original } from "../fixtures/fact-check-cases.ts";
import { CASES, EXPECT, LABEL1, LABEL2, caseByLabel } from "../fixtures/sample-cases.ts";
import { leafValues } from "./dict-helpers.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const en = pick(enMod, "en");
const zh = pick(zhMod, "zh");
const norm = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

describe("criterion 1: fixtures", () => {
  it("the examples module exports exactly two cases with the two labels", () => {
    expect(CASES.map((c) => c.label)).toEqual([LABEL1, LABEL2]);
    for (const c of CASES) {
      for (const k of ["id", "label", "original", "jd", "mode", "lang"] as const) {
        expect(typeof c[k], k).toBe("string");
        expect(c[k].trim(), k).not.toBe("");
      }
    }
    expect(new Set(CASES.map((c) => c.id)).size).toBe(2);
  });
  for (const [label, base] of [[LABEL1, case1Original], [LABEL2, case2Original]] as const) {
    const want = EXPECT[label];
    describe(label, () => {
      it("original is the base resume exactly as quoted; the job description is the case's", () => {
        const c = caseByLabel(label);
        expect(c.original.trim()).toBe(base.trim());
        expect(c.jd).toContain(want.jdLine);
      });
      it("mode and language match the case headers", () => {
        const c = caseByLabel(label);
        expect(c.mode).toBe(want.mode);
        expect(c.lang).toBe(want.lang);
      });
      it("factCheck gives no red and no amber finding", () => {
        const c = caseByLabel(label);
        expect(factCheck(c.original, c.output, { outputLang: c.lang as "en" | "zh" })).toEqual([]);
      });
      it("every item of 'Not in this version' is covered by notIncluded", () => {
        const c = caseByLabel(label);
        const sources = c.output.notIncluded.map((n) => norm(n.source));
        for (const item of want.notIncluded) {
          expect(sources.some((s) => s.includes(norm(item))), item).toBe(true);
        }
        for (const n of c.output.notIncluded) expect(norm(c.original)).toContain(norm(n.source));
      });
      it("changes come from the case's 'What changed' list", () => {
        const c = caseByLabel(label);
        expect(c.output.changes).toHaveLength(want.changes);
        for (const ch of c.output.changes) {
          expect(ch.where.trim()).not.toBe("");
          expect(ch.what.trim()).not.toBe("");
        }
      });
      it("the prepared resume carries the person's name", () => {
        expect(caseByLabel(label).output.resume.basics.name).toBe(want.name);
      });
    });
  }
});

describe("criterion 7: dictionaries and scope", () => {
  it("the Example result label is in both dictionaries, which keep one shape and no empty string", () => {
    expect(leafValues(en).some((v) => norm(v).includes("Example result (no AI call)"))).toBe(true);
    expect(leafValues(zh).some((v) => norm(v).includes("示例结果（未调用 AI）"))).toBe(true);
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const d of [en, zh]) for (const v of leafValues(d)) expect(v.trim()).not.toBe("");
    expect(en["flow.example"]).toBe("Try an example");
    expect(zh["flow.example"]).toBe("用示例试试");
  });
  it("no new dependency", () => {
    let base: string;
    try {
      base = execSync("git show origin/main:package.json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return; // no origin/main here: the coordinator's diff check covers it
    }
    const a = JSON.parse(base) as Record<string, unknown>;
    const b = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, unknown>;
    expect(b.dependencies).toEqual(a.dependencies);
    expect(b.devDependencies).toEqual(a.devDependencies);
  });
  it("public/_headers and the security, privacy and templates folders are untouched", () => {
    let changed: string;
    try {
      changed =
        execSync("git diff --name-only origin/main", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) +
        execSync("git ls-files --others --exclude-standard", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return;
    }
    const hit = changed.split("\n").filter((f) => /^(public\/_headers|src\/(security|privacy|templates)\/)/.test(f));
    expect(hit).toEqual([]);
  });
});
