// resume-sg#89: the check counts of the example page come from a small pure function, never hard-coded (brief v10.1 E).
// Contract: src/examples/checkCounts.ts exports
//   checkCounts(original: string, output: TailorOutput, opts: { outputLang: OutputLang }):
//     Record<"entries" | "numbers" | "dates" | "orgs", { found: number; checked: number }>
// "checked" = how many fields of that kind the fact check looked at (experience and project entries, numbers, dates,
// companies and schools); "found" = how many of them it found in the original. Pure: same input, same output.
import { describe, expect, it } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import { checkCounts } from "../../src/examples/checkCounts.ts";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import { KINDS } from "./example-page-helpers.tsx";

describe("checkCounts: pure counts per kind", () => {
  for (const c of SAMPLE_CASES) {
    it(`${c.id}: four kinds, found <= checked, all checked at least 1, clean case has found = checked`, () => {
      const r = checkCounts(c.original, c.output, { outputLang: c.lang });
      expect(Object.keys(r).sort()).toEqual([...KINDS].sort());
      for (const k of KINDS) {
        expect(r[k].checked, `${k} checked`).toBeGreaterThan(0);
        expect(r[k].found, `${k} found`).toBeLessThanOrEqual(r[k].checked);
      }
      expect(factCheck(c.original, c.output, { outputLang: c.lang })).toEqual([]);
      for (const k of KINDS) expect(r[k].found, `${k} on a clean case`).toBe(r[k].checked);
    });
    it(`${c.id}: deterministic and does not change its input`, () => {
      const before = JSON.stringify(c.output);
      const a = checkCounts(c.original, c.output, { outputLang: c.lang });
      const b = checkCounts(c.original, c.output, { outputLang: c.lang });
      expect(a).toEqual(b);
      expect(JSON.stringify(c.output)).toBe(before);
    });
  }

  it("an added employer raises entries and orgs checked and leaves orgs found below checked", () => {
    const c = structuredClone(SAMPLE_CASES[0]);
    if (!c) throw new Error("no case");
    const base = checkCounts(c.original, c.output, { outputLang: c.lang });
    c.output.resume.experience.push({
      id: "e99",
      company: "Phantom Corp",
      title: "Chief Fiction Officer",
      location: "",
      start: "Jan 2020",
      end: "Dec 2020",
      source: "Phantom Corp — Chief Fiction Officer — Jan 2020 – Dec 2020",
      bullets: [],
    });
    const r = checkCounts(c.original, c.output, { outputLang: c.lang });
    expect(r.entries.checked).toBe(base.entries.checked + 1);
    expect(r.orgs.checked).toBeGreaterThan(base.orgs.checked);
    expect(r.orgs.found).toBeLessThan(r.orgs.checked);
  });

  it("removing an experience entry lowers entries checked (the counts follow the content)", () => {
    const c = structuredClone(SAMPLE_CASES[0]);
    if (!c) throw new Error("no case");
    const base = checkCounts(c.original, c.output, { outputLang: c.lang });
    c.output.resume.experience.pop();
    const r = checkCounts(c.original, c.output, { outputLang: c.lang });
    expect(r.entries.checked).toBeLessThan(base.entries.checked);
  });
});
