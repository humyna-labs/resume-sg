/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are fixed by the fixtures */
// resume-sg#49 (name-mask, brief v7.1 section 4 and criteria 13, 16): fact-check on the restored output.
// Contract: factCheck(original, out, { outputLang?, maskRows?: MaskRow[] }). A company or school name (experience[i].company,
// education[i].school) that is not a substring of the original, when outputLang differs from the language of the original,
// gives ONE amber Finding { level: "amber", kind: "name", where: "experience[i].company" | "education[i].school", value: <the name> }
// (the UI renders it as the section-4 line with "Add to the name table"). A name equal (case-insensitive, trimmed) to the
// showAs of a maskRows entry gives nothing, and in the same language does not give red unsourced either.
import { describe, expect, it } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import type { Finding, TailorOutput } from "../../src/ai/types.ts";
import { emptyOutput } from "../fixtures/tailor-flow.ts";

const ZH = ["陈示例 · 后端工程师", "星河示范科技有限公司 · 2020 – 2023", "- 搭建清算服务，服务 3 个团队。", "北辰示范大学 学士 2016 – 2020"].join("\n");
const EN = ["Alex Example", "Backend Engineer, Acme Example Ltd, 2020 - 2023", "BSc Computing, Northbridge Demo University, 2016 - 2020"].join("\n");

const kindOf = (f: Finding[], k: string) => f.filter((x) => (x.kind as string) === k);
const red = (f: Finding[]) => f.filter((x) => x.level === "red");

function out(company: string, school: string, srcCompany: string, srcSchool: string): TailorOutput {
  const o = emptyOutput();
  o.resume.experience = [{ id: "e1", company, title: "", location: "", start: "2020", end: "2023", source: srcCompany, bullets: [] }];
  o.resume.education = [{ id: "d1", school, degree: "", start: "2016", end: "2020", details: [], source: srcSchool }];
  return o;
}
const zhSrc = ["星河示范科技有限公司 · 2020 – 2023", "北辰示范大学 学士 2016 – 2020"] as const;
const enSrc = ["Backend Engineer, Acme Example Ltd, 2020 - 2023", "BSc Computing, Northbridge Demo University, 2016 - 2020"] as const;
const NAME_C = "Xinghe Demo Technology Co., Ltd.";
const NAME_S = "Beichen Demo University";

describe("criterion 16: the amber name line", () => {
  it("zh original, en output: each company and school written differently gives one amber name finding and no red", () => {
    const f = factCheck(ZH, out(NAME_C, NAME_S, ...zhSrc), { outputLang: "en" });
    expect(red(f)).toEqual([]);
    const n = kindOf(f, "name");
    expect(n.map((x) => [x.level, x.where, x.value]).sort()).toEqual(
      [["amber", "education[0].school", NAME_S], ["amber", "experience[0].company", NAME_C]].sort(),
    );
  });
  it("a name that is a substring of the original gives nothing (zh kept as written)", () => {
    const f = factCheck(ZH, out("星河示范科技有限公司", "北辰示范大学", ...zhSrc), { outputLang: "en" });
    expect(kindOf(f, "name")).toEqual([]);
    expect(red(f)).toEqual([]);
  });
  it("en original, zh output: a company not in the original gives the amber name line (besides the existing red rule)", () => {
    const f = factCheck(EN, out("示例公司", "北桥示范大学", ...enSrc), { outputLang: "zh" });
    expect(kindOf(f, "name").map((x) => x.value).sort()).toEqual(["北桥示范大学", "示例公司"].sort());
    expect(kindOf(f, "name").every((x) => x.level === "amber")).toBe(true);
  });
  it("same language: no name finding at all", () => {
    expect(kindOf(factCheck(EN, out("Acme Example Ltd", "Northbridge Demo University", ...enSrc), { outputLang: "en" }), "name")).toEqual([]);
    expect(kindOf(factCheck(ZH, out("星河示范科技有限公司", "北辰示范大学", ...zhSrc), { outputLang: "zh" }), "name")).toEqual([]);
  });
  it("without outputLang no name finding is made (the language of the output is unknown)", () => {
    expect(kindOf(factCheck(ZH, out(NAME_C, NAME_S, ...zhSrc)), "name")).toEqual([]);
  });
  it("only company and school names: a title or project name written in English gives no name finding", () => {
    const o = out("星河示范科技有限公司", "北辰示范大学", ...zhSrc);
    o.resume.experience[0]!.title = "Backend Engineer";
    expect(kindOf(factCheck(ZH, o, { outputLang: "en" }), "name")).toEqual([]);
  });
  it("two entries with the same new name give one finding per place, each with its own where", () => {
    const o = out(NAME_C, "北辰示范大学", ...zhSrc);
    o.resume.experience.push({ ...structuredClone(o.resume.experience[0]!), id: "e2" });
    const n = kindOf(factCheck(ZH, o, { outputLang: "en" }), "name");
    expect(n.map((x) => x.where).sort()).toEqual(["experience[0].company", "experience[1].company"]);
  });
});

describe("criterion 13 / 16: a showAs pair is the same name everywhere", () => {
  const rows: MaskRow[] = [
    { type: "company", written: "星河示范科技有限公司", showAs: NAME_C },
    { type: "school", written: "北辰示范大学", showAs: NAME_S },
  ];
  it("zh to en: both pairs give no name finding and no red", () => {
    const f = factCheck(ZH, out(NAME_C, NAME_S, ...zhSrc), { outputLang: "en", maskRows: rows });
    expect(kindOf(f, "name")).toEqual([]);
    expect(red(f)).toEqual([]);
  });
  it("the pair match ignores case and surrounding spaces; an unlisted name still gives the line", () => {
    const f = factCheck(ZH, out(` ${NAME_C.toUpperCase()} `, "Other Demo University", ...zhSrc), { outputLang: "en", maskRows: rows });
    expect(kindOf(f, "name").map((x) => x.value.trim())).toEqual(["Other Demo University"]);
  });
  it("same language (zh output with an English show-as): no red unsourced for the paired name", () => {
    const f = factCheck(ZH, out(NAME_C, "北辰示范大学", ...zhSrc), { outputLang: "zh", maskRows: rows });
    expect(red(f)).toEqual([]);
  });
  it("without the pair the same output is red in the same language (the pair is what clears it)", () => {
    const f = factCheck(ZH, out(NAME_C, "北辰示范大学", ...zhSrc), { outputLang: "zh" });
    expect(red(f).length).toBeGreaterThan(0);
  });
});
