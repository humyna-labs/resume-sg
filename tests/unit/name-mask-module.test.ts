/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are fixed by the fixtures */
// resume-sg#49 (name mask, brief v7.1) sections 2 and 3, the pure module src/ai/mask.ts. Synthetic names only.
//
// Contract the builder must provide in src/ai/mask.ts (the issue fixes maskInputs and unmaskOutput; these tests fix the rest):
//   type MaskRow = { type: "person" | "company" | "school" | "other"; written: string; showAs?: string }
//   MAX_ROWS = 20
//   maskInputs(texts: string[], rows: MaskRow[]) -> {
//     texts: string[];                     // masked, same order and length as the input
//     tokens: string[];                    // per row (same order as rows): "[[COMPANY_1]]", numbered per type in row order
//     map: Record<string, MaskRow>;        // token -> row
//     counts: number[][];                  // counts[row][input] = number of replaced places
//     rows: MaskRow[];
//   }
//     It throws MaskInputError (exported class, name "MaskInputError") when any text already holds a token-like
//     string ("[[" + PERSON | COMPANY | SCHOOL | OTHER), before anything is replaced.
//   checkRow(candidate: MaskRow, existing: MaskRow[]) -> null | { en: string; zh: string }
//     null when the row may be added; otherwise a plain message in both languages (21st row, written shorter than 2 or
//     longer than 80 characters after trimming, case-insensitive duplicate of an existing written).
//   findTokenLike(text: string) -> string[]   // every token-like string: exact tokens and the near misses of section 3
//   unmaskOutput(output, masked /* the maskInputs result */) -> { output, problems: { path: string; code: string }[] }
//     Walks every string value of any JSON-like value (keys are never changed). In values under a key named "source",
//     and in the quote fields "jdQuote" and "evidenceQuote", a token becomes the row's "written"; everywhere else it
//     becomes "showAs" when set, otherwise "written". A token-like string that is not one of masked.tokens, written
//     exactly, is a problem: one { path, code: "token" } per place (resume-sg#84), the path in the same notation as the tailor
//     validator ("resume.experience[0].company"); the output is then not trustworthy and the caller retries.
// Synthetic data only.
import { describe, expect, it } from "vitest";
import { MAX_ROWS, MaskInputError, checkRow, findTokenLike, maskInputs, unmaskOutput } from "../../src/ai/mask.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import tailorPrompt from "../../src/ai/prompts/tailor.txt?raw";
import matchPrompt from "../../src/ai/prompts/match.txt?raw";
import maskSrc from "../../src/ai/mask.ts?raw";

const row = (type: MaskRow["type"], written: string, showAs?: string): MaskRow => ({ type, written, ...(showAs ? { showAs } : {}) });

describe("criterion 5: tokens", () => {
  it("[[PERSON_n]], [[COMPANY_n]], [[SCHOOL_n]], [[OTHER_n]], numbered per type in row order", () => {
    const rows = [
      row("company", "星河示范科技有限公司"),
      row("person", "陈示例"),
      row("company", "岚帆示范支付"),
      row("school", "北辰示范大学"),
      row("other", "示范项目甲"),
      row("person", "Alex Example"),
    ];
    const m = maskInputs(["x"], rows);
    expect(m.tokens).toEqual(["[[COMPANY_1]]", "[[PERSON_1]]", "[[COMPANY_2]]", "[[SCHOOL_1]]", "[[OTHER_1]]", "[[PERSON_2]]"]);
    expect(Object.keys(m.map).sort()).toEqual([...m.tokens].sort());
    expect(m.map["[[COMPANY_2]]"]?.written).toBe("岚帆示范支付");
  });
  it("the masked text holds the token and not the name", () => {
    const m = maskInputs(["陈示例 在 星河示范科技有限公司 工作"], [row("person", "陈示例"), row("company", "星河示范科技有限公司")]);
    expect(m.texts).toEqual(["[[PERSON_1]] 在 [[COMPANY_1]] 工作"]);
  });
  it("no rows: the texts come back unchanged", () => {
    const m = maskInputs(["a b", "c d"], []);
    expect(m.texts).toEqual(["a b", "c d"]);
    expect(m.tokens).toEqual([]);
  });
});

describe("criterion 6: limits, each with a plain message in both languages", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => row("other", `Example item ${i + 100}`));
  const refused = (r: MaskRow, existing: MaskRow[] = []) => {
    const p = checkRow(r, existing);
    expect(p).not.toBeNull();
    expect((p?.en ?? "").trim().length).toBeGreaterThan(5);
    expect((p?.zh ?? "").trim().length).toBeGreaterThan(2);
    expect(p?.zh).toMatch(/\p{Script=Han}/u);
    return p;
  };
  it("MAX_ROWS is 20; the 20th row is accepted, the 21st refused", () => {
    expect(MAX_ROWS).toBe(20);
    expect(checkRow(row("company", "Zenith Demo Ltd"), many(19))).toBeNull();
    refused(row("company", "Zenith Demo Ltd"), many(20));
  });
  it("one character (after trimming) is refused, two are accepted", () => {
    refused(row("company", "A"));
    refused(row("company", "   B   "));
    refused(row("company", ""));
    expect(checkRow(row("company", "星河"), [])).toBeNull();
    expect(checkRow(row("company", " AB "), [])).toBeNull();
  });
  it("over 80 characters after trimming is refused, exactly 80 accepted", () => {
    refused(row("other", "x".repeat(81)));
    expect(checkRow(row("other", "x".repeat(80)), [])).toBeNull();
    expect(checkRow(row("other", `  ${"y".repeat(80)}  `), [])).toBeNull();
  });
  it("a case-insensitive duplicate is refused", () => {
    refused(row("company", "ACME EXAMPLE LTD"), [row("company", "Acme Example Ltd")]);
    refused(row("person", " acme example ltd "), [row("company", "Acme Example Ltd")]);
    expect(checkRow(row("company", "Acme Demo Ltd"), [row("company", "Acme Example Ltd")])).toBeNull();
  });
});

describe("criterion 7: matching", () => {
  it("longest first: 星河云 wins over 星河 whatever the row order", () => {
    for (const rows of [[row("company", "星河"), row("company", "星河云")], [row("company", "星河云"), row("company", "星河")]]) {
      const m = maskInputs(["星河云 与 星河"], rows);
      const tokOf = (w: string) => m.tokens[rows.findIndex((r) => r.written === w)] as string;
      expect(m.texts[0]).toBe(`${tokOf("星河云")} 与 ${tokOf("星河")}`);
      expect(m.counts.map((c) => c[0])).toEqual([1, 1]);
    }
  });
  it("CJK: plain substring, even inside a longer run of characters", () => {
    const m = maskInputs(["毕业于北辰示范大学计算机系，北辰示范大学"], [row("school", "北辰示范大学")]);
    expect(m.texts[0]).toBe("毕业于[[SCHOOL_1]]计算机系，[[SCHOOL_1]]");
  });
  it("Latin: case-insensitive, and only where no letter or digit precedes or follows", () => {
    const text = "Acme, acme, （Acme）, Acmeville, xAcme, Acme2, 1Acme, ACME, Acmé, 'Acme'";
    const m = maskInputs([text], [row("company", "Acme")]);
    expect(m.texts[0]).toBe("[[COMPANY_1]], [[COMPANY_1]], （[[COMPANY_1]]）, Acmeville, xAcme, Acme2, 1Acme, [[COMPANY_1]], Acmé, '[[COMPANY_1]]'");
    expect(m.counts[0]).toEqual([5]);
  });
  it("Latin with a space inside: the whole phrase, and 'Acme Example Ltd' does not hit 'Acme Example Ltdx'", () => {
    const m = maskInputs(["Acme Example Ltd hired me; later Acme Example Ltdx did not"], [row("company", "acme example ltd")]);
    expect(m.texts[0]).toBe("[[COMPANY_1]] hired me; later Acme Example Ltdx did not");
  });
  it("the same masking for every input, and the token map is shared", () => {
    const m = maskInputs(["Alex Example at Acme Example Ltd", "Acme Example Ltd wants Alex Example"], [row("person", "Alex Example"), row("company", "Acme Example Ltd")]);
    expect(m.texts).toEqual(["[[PERSON_1]] at [[COMPANY_1]]", "[[COMPANY_1]] wants [[PERSON_1]]"]);
  });
  it("a name is never replaced inside a token that was just inserted", () => {
    const m = maskInputs(["Alex Example and COMPANY"], [row("person", "Alex Example"), row("other", "COMPANY"), row("other", "PERSON")]);
    expect(m.texts[0]).toBe("[[PERSON_1]] and [[OTHER_1]]");
  });
});

describe("criterion 5 of section 6: counts per row and input, 0 when not found", () => {
  it("counts[row][input]", () => {
    const rows = [row("company", "星河示范科技有限公司"), row("person", "陈示例"), row("school", "北辰示范大学")];
    const resume = "陈示例 · 星河示范科技有限公司 · 星河示范科技有限公司 · 星河示范科技有限公司";
    const jd = "陈示例 陈示例";
    const m = maskInputs([resume, jd], rows);
    expect(m.counts).toEqual([[3, 0], [1, 2], [0, 0]]);
  });
});

describe("criterion 9: a text that already holds a token-like string is refused", () => {
  it.each(["[[PERSON_1]]", "[[COMPANY_3]]", "[[SCHOOL_1]]", "[[OTHER_2]]", "see [[COMPANY", "x [[PERSON_ y"])(
    "%s in the resume or in the JD throws MaskInputError",
    (bad) => {
      const rows = [row("company", "Acme Example Ltd")];
      expect(() => maskInputs([`fine text ${bad}`, "jd"], rows)).toThrow(MaskInputError);
      expect(() => maskInputs(["resume", `jd ${bad}`], rows)).toThrow(MaskInputError);
      try {
        maskInputs([`a ${bad}`, "b"], rows);
      } catch (e) {
        expect((e as Error).name).toBe("MaskInputError");
        expect((e as Error).message.trim().length).toBeGreaterThan(10);
      }
    },
  );
  it("ordinary double brackets are fine", () => {
    expect(() => maskInputs(["see [[1]] and [[note]] and [x]", "jd"], [row("company", "Acme Example Ltd")])).not.toThrow();
  });
});

describe("criterion 10 and 15: the prompts", () => {
  for (const [name, text] of [["tailor.txt", tailorPrompt], ["match.txt", matchPrompt]] as const) {
    it(`${name} carries the token rule`, () => {
      expect(text).toContain("[[");
      expect(text).toMatch(/\[\[(COMPANY|PERSON|SCHOOL|OTHER)_\d\]\]/);
      expect(text).toMatch(/real names|hidden/i);
      expect(text).toMatch(/exactly/i);
      expect(text).toMatch(/bracket/i);
      for (const w of ["translate", "expand", "guess", "merge", "drop"]) expect(text, w).toMatch(new RegExp(w, "i"));
      expect(text).toMatch(/source/i);
      expect(text).toMatch(/as they appear in the original|as in the original|as written in the original/i);
    });
  }
  it("tailor.txt: company and school names follow the section-4 rule", () => {
    expect(tailorPrompt).not.toMatch(/names of people, companies, products and technologies stay as they are written/i);
    expect(tailorPrompt).toMatch(/official/i);
    expect(tailorPrompt).toMatch(/Hanyu Pinyin/i);
    expect(tailorPrompt).toMatch(/Co\., Ltd\./);
    expect(tailorPrompt).toMatch(/invent/i);
  });
  it("tailor.txt: people, products and technologies keep the old rule", () => {
    expect(tailorPrompt).toMatch(/names of people, products and technologies stay as they are written in the original/i);
  });
});

describe("criterion 11 and 12: coming back", () => {
  const rows = [row("company", "星河示范科技有限公司", "Xinghe Demo Technology Co., Ltd."), row("person", "陈示例"), row("school", "北辰示范大学", "Beichen Demo University")];
  const masked = () => maskInputs(["陈示例 星河示范科技有限公司 北辰示范大学"], rows);
  const out = () => ({
    resume: {
      basics: { name: "[[PERSON_1]]" },
      summary: "Led payments at [[COMPANY_1]]; studied at [[SCHOOL_1]]; [[COMPANY_1]] again.",
      experience: [{ company: "[[COMPANY_1]]", source: "后端 · [[COMPANY_1]] · 2021", bullets: [{ text: "At [[COMPANY_1]]", source: "[[PERSON_1]] 于 [[COMPANY_1]]" }] }],
      education: [{ school: "[[SCHOOL_1]]", source: "毕业于[[SCHOOL_1]]" }],
    },
    changes: [{ where: "x", what: "Kept [[SCHOOL_1]]" }],
  });
  it("source fields get 'as written'; other fields get 'show as' when set, else 'as written'", () => {
    const { output, problems } = unmaskOutput(out(), masked());
    expect(problems).toEqual([]);
    const o = output as ReturnType<typeof out>;
    expect(o.resume.basics.name).toBe("陈示例");
    expect(o.resume.summary).toBe("Led payments at Xinghe Demo Technology Co., Ltd.; studied at Beichen Demo University; Xinghe Demo Technology Co., Ltd. again.");
    expect(o.resume.experience[0]?.company).toBe("Xinghe Demo Technology Co., Ltd.");
    expect(o.resume.experience[0]?.source).toBe("后端 · 星河示范科技有限公司 · 2021");
    expect(o.resume.experience[0]?.bullets[0]?.text).toBe("At Xinghe Demo Technology Co., Ltd.");
    expect(o.resume.experience[0]?.bullets[0]?.source).toBe("陈示例 于 星河示范科技有限公司");
    expect(o.resume.education[0]?.school).toBe("Beichen Demo University");
    expect(o.resume.education[0]?.source).toBe("毕业于北辰示范大学");
    expect(o.changes[0]?.what).toBe("Kept Beichen Demo University");
  });
  it("match quote fields get 'as written' too, so the quote check runs unchanged", () => {
    const { output } = unmaskOutput({ requirements: [{ jdQuote: "[[COMPANY_1]] hires", evidenceQuote: "[[PERSON_1]] at [[COMPANY_1]]", note: "[[COMPANY_1]]" }] }, masked());
    const r = (output as { requirements: Record<string, string>[] }).requirements[0] as Record<string, string>;
    expect(r["jdQuote"]).toBe("星河示范科技有限公司 hires");
    expect(r["evidenceQuote"]).toBe("陈示例 at 星河示范科技有限公司");
    expect(r["note"]).toBe("Xinghe Demo Technology Co., Ltd.");
  });
  it("does not change the input object, and does not change keys or non-string values", () => {
    const input = { a: 1, b: null, c: true, list: ["[[PERSON_1]]", 2], "[[PERSON_1]]": "key stays" };
    const copy = JSON.parse(JSON.stringify(input));
    const { output } = unmaskOutput(input, masked());
    expect(input).toEqual(copy);
    expect(output).toEqual({ a: 1, b: null, c: true, list: ["陈示例", 2], "[[PERSON_1]]": "key stays" });
  });
  it.each([
    ["[[COMPANY 1]]"],
    ["[COMPANY_1]"],
    ["COMPANY_1"],
    ["[[公司_1]]"],
    ["[[COMPANY_7]]"],
    ["[[OTHER_1]]"],
    ["[[company_1]]"],
    ["[[COMPANY_1]"],
  ])("near miss or unknown token %s is a problem with its path", (bad) => {
    const o = out();
    o.resume.experience[0]!.company = `Worked at ${bad}`;
    const { problems } = unmaskOutput(o, masked());
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.some((p) => p.path === "resume.experience[0].company" && p.code === "token")).toBe(true);
  });
  it("an exact token that was sent is not a problem", () => {
    expect(unmaskOutput(out(), masked()).problems).toEqual([]);
  });
});

describe("findTokenLike: the final guard and the near misses", () => {
  it.each(["[[COMPANY_1]]", "[[PERSON_12]]", "[[COMPANY 1]]", "[COMPANY_1]", "COMPANY_1", "[[公司_1]]", "x [[SCHOOL_2]] y", "OTHER_3"])("finds %s", (s) => {
    expect(findTokenLike(s).length).toBeGreaterThan(0);
  });
  it.each(["Acme Example Ltd", "company one", "a [[note]] here", "", "personal growth", "[1] and [2]"])("finds nothing in %j", (s) => {
    expect(findTokenLike(s)).toEqual([]);
  });
});

describe("criterion 4 of the issue: no innerHTML in the new module", () => {
  it("mask.ts is pure: no DOM, no innerHTML", () => {
    expect(maskSrc).not.toMatch(/innerHTML|dangerouslySetInnerHTML|document\.|window\./);
  });
});
