/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are fixed by the fixtures */
// resume-sg#49 criteria 13 and 16, section 6 test 7: fact-check and the names of section 4. Synthetic names only.
//
// Contract:
//  - factCheck(original, out, opts?: { outputLang?; nameRows?: MaskRow[] })   (nameRows = the user's name table)
//  - FindingKind gets "name". When the output language differs from the original (detectLang of the original vs
//    opts.outputLang), every company (experience[i].company) and school (education[i].school) that is not a substring of
//    the original gives ONE finding { level: "amber", kind: "name", where: "<path>", value: "<the name as the AI wrote it>" }.
//    No red finding is added for it (zh -> en stays without red). A name covered by a row (value equals the row's "showAs",
//    or equals its "written") gives nothing. Same-language runs never give a "name" finding.
import { describe, expect, it } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import type { Finding, TailorOutput } from "../../src/ai/types.ts";
import { emptySourced } from "../fixtures/fact-check-cases.ts";

const names = (f: Finding[]) => f.filter((x) => (x.kind as string) === "name");
const red = (f: Finding[]) => f.filter((x) => x.level === "red");
const opts = (outputLang: "en" | "zh", nameRows?: MaskRow[]) => ({ outputLang, ...(nameRows ? { nameRows } : {}) }) as never;

const zhOriginal = ["工程师 · 星河示范科技有限公司 · 2020 – 2021", "- 搭建计费系统，服务 3 个团队。", "市场营销 学士 · 北辰示范大学 · 2016 – 2020"].join("\n");
function enOut(company = "Xinghe Demo Technology Co., Ltd.", school = "Beichen Demo University"): TailorOutput {
  const r = emptySourced();
  r.experience = [
    {
      id: "e1", company, title: "Engineer", location: "", start: "2020", end: "2021",
      source: "工程师 · 星河示范科技有限公司 · 2020 – 2021",
      bullets: [{ text: "Built the billing system for 3 teams.", source: "搭建计费系统，服务 3 个团队。" }],
    },
  ];
  r.education = [{ id: "d1", school, degree: "Bachelor of Marketing", start: "2016", end: "2020", details: [], source: "市场营销 学士 · 北辰示范大学 · 2016 – 2020" }];
  return { resume: r, changes: [], notIncluded: [] };
}
const enOriginal = ["Engineer, Acme Example Ltd, 2020 - 2021", "- Built the billing API used by 3 teams.", "BSc Marketing, Northfield Demo University, 2016 - 2020"].join("\n");
function zhOut(company = "阿克米示例有限公司", school = "北原示范大学"): TailorOutput {
  const r = emptySourced();
  r.experience = [
    {
      id: "e1", company, title: "工程师", location: "", start: "2020", end: "2021",
      source: "Engineer, Acme Example Ltd, 2020 - 2021",
      bullets: [{ text: "构建计费 API，服务 3 个团队。", source: "Built the billing API used by 3 teams." }],
    },
  ];
  r.education = [{ id: "d1", school, degree: "市场营销学士", start: "2016", end: "2020", details: [], source: "BSc Marketing, Northfield Demo University, 2016 - 2020" }];
  return { resume: r, changes: [], notIncluded: [] };
}

describe("criterion 16: an unlisted company or school written differently gives one amber line", () => {
  it("zh original, en output: one amber 'name' per company and per school, no red, the value is the name as written by the AI", () => {
    const f = factCheck(zhOriginal, enOut(), opts("en"));
    expect(names(f).map((x) => [x.level, x.where, x.value]).sort()).toEqual(
      [
        ["amber", "education[0].school", "Beichen Demo University"],
        ["amber", "experience[0].company", "Xinghe Demo Technology Co., Ltd."],
      ].sort(),
    );
    expect(red(f)).toEqual([]);
    expect(new Set(f.map((x) => x.id)).size).toBe(f.length);
  });
  it("en original, zh output: the same two amber lines", () => {
    const f = factCheck(enOriginal, zhOut(), opts("zh"));
    expect(names(f).map((x) => [x.level, x.value]).sort()).toEqual([["amber", "北原示范大学"], ["amber", "阿克米示例有限公司"]].sort());
  });
  it("a name that is a substring of the original gives nothing", () => {
    const o = enOut("Co", "Beichen Demo University");
    const f = factCheck("Engineer, Co, 2020", o, opts("zh"));
    expect(names(f).map((x) => x.value)).not.toContain("Co");
    const same = zhOut("Acme Example Ltd", "Northfield Demo University");
    expect(names(factCheck(enOriginal, same, opts("zh"))).map((x) => x.value)).toEqual([]);
  });
  it("a same-language run never gives a 'name' finding", () => {
    expect(names(factCheck(enOriginal, enOut("Zenith Ltd", "Zenith University"), opts("en")))).toEqual([]);
    expect(names(factCheck(zhOriginal, zhOut("天顶有限公司", "天顶大学"), opts("zh")))).toEqual([]);
  });
  it("faithful names (kept as in the original) in a cross-language run give nothing", () => {
    const o = zhOut("Acme Example Ltd", "Northfield Demo University");
    expect(names(factCheck(enOriginal, o, opts("zh")))).toEqual([]);
  });
  it("every other finding is as before (the name line is the only new one)", () => {
    const withName = factCheck(zhOriginal, enOut(), opts("en"));
    const rows: MaskRow[] = [
      { type: "company", written: "星河示范科技有限公司", showAs: "Xinghe Demo Technology Co., Ltd." },
      { type: "school", written: "北辰示范大学", showAs: "Beichen Demo University" },
    ];
    const paired = factCheck(zhOriginal, enOut(), opts("en", rows));
    expect(paired.map((x) => x.id).sort()).toEqual(withName.filter((x) => (x.kind as string) !== "name").map((x) => x.id).sort());
  });
});

describe("criterion 13 and section 6 test 7: a 'show as' pair is one name everywhere", () => {
  const pairZh: MaskRow[] = [
    { type: "company", written: "星河示范科技有限公司", showAs: "Xinghe Demo Technology Co., Ltd." },
    { type: "school", written: "北辰示范大学", showAs: "Beichen Demo University" },
  ];
  it("zh -> en with both pairs: no 'name' finding, no red", () => {
    const f = factCheck(zhOriginal, enOut(), opts("en", pairZh));
    expect(names(f)).toEqual([]);
    expect(red(f)).toEqual([]);
  });
  it("en -> zh with a pair: no 'name' finding, and no red for the Chinese company", () => {
    const rows: MaskRow[] = [{ type: "company", written: "Acme Example Ltd", showAs: "阿克米示例有限公司" }];
    const f = factCheck(enOriginal, zhOut(), opts("zh", rows));
    expect(names(f).map((x) => x.value)).toEqual(["北原示范大学"]);
    expect(red(f).filter((x) => x.where.includes("company"))).toEqual([]);
  });
  it("a pair covers the name in a same-language run too: no red unsourced for the 'show as' text", () => {
    const rows: MaskRow[] = [{ type: "company", written: "Acme Example Ltd", showAs: "Acme Demo Group" }];
    const o = zhOut("Acme Demo Group", "Northfield Demo University");
    o.resume.experience[0]!.title = "Engineer";
    const f = factCheck(enOriginal, o, opts("en", rows));
    expect(red(f).filter((x) => x.where.includes("company"))).toEqual([]);
    expect(names(f)).toEqual([]);
  });
  it("a name not in any pair still gives its line next to a paired one", () => {
    const f = factCheck(zhOriginal, enOut(undefined, "Unlisted Demo University"), opts("en", [pairZh[0]!]));
    expect(names(f).map((x) => x.value)).toEqual(["Unlisted Demo University"]);
  });
  it("does not mutate its inputs and is repeatable", () => {
    const out = enOut();
    const before = JSON.stringify(out);
    const a = factCheck(zhOriginal, out, opts("en", pairZh));
    expect(JSON.stringify(out)).toBe(before);
    expect(factCheck(zhOriginal, enOut(), opts("en", pairZh))).toEqual(a);
  });
});
