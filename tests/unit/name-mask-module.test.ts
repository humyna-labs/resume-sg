// resume-sg#49 (name-mask, brief v7.1 sections 2 and 3): the pure module src/ai/mask.ts. Fictional names only.
//
// The issue fixes maskInputs and unmaskOutput by name; these tests fix the rest of the shape (the builder follows it):
//   type MaskRow = { type: "person" | "company" | "school" | "other"; written: string; showAs?: string }
//   maskInputs(texts: string[], rows: MaskRow[]): MaskResult
//     MaskResult = {
//       texts: string[];      // the masked texts, same order as `texts`
//       tokens: string[];     // tokens[i] is the token of rows[i] ("[[COMPANY_1]]"); "" for a row that is not applied (blank "written")
//       counts: number[][];   // counts[i][j] = how many places of texts[j] rows[i] replaced
//       map: unknown;         // the token map, opaque to the tests; unmaskOutput needs it, so the whole result is passed back
//     }
//   unmaskOutput<T>(output: T, masked: MaskResult): { output: T; problems: string[] }
//     restores a parsed output (any JSON shape) by section 3: `source`, `jdQuote` and `evidenceQuote` strings get "written",
//     every other string gets showAs ?? written. `problems` are "path: message" lines (the same path form as tailor.ts's
//     validator, for example "resume.summary: ...") for every token-like string that was not sent, written exactly,
//     and for a token-like string left after the restore. Empty when all is well.
//   hasTokenLike(text: string): boolean  // "[[" + PERSON | COMPANY | SCHOOL | OTHER anywhere in the text
//   class MaskInputError extends Error   // thrown by runTailor / runMatch (see name-mask-calls.test.ts) before any request
//   validateRows(rows: MaskRow[]): { index: number; code: "too-many" | "too-short" | "too-long" | "duplicate"; message: { zh: string; en: string } }[]
//     the 21st row is index 20 with code "too-many".
import { describe, expect, it } from "vitest";
import { MaskInputError, hasTokenLike, maskInputs, unmaskOutput, validateRows } from "../../src/ai/mask.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import { factCheck } from "../../src/ai/factCheck.ts";
import {
  COMPANY, COMPANY_SHOW, JD, MASKED_JD, MASKED_ORIGINAL, NEAR_MISSES, ORIGINAL, PERSON, ROWS, SCHOOL, SCHOOL_SHOW, WRITTEN,
  maskedOutput, restoredOutput, withSummary,
} from "../fixtures/name-mask.ts";
import type { MatchOutput } from "../../src/ai/types.ts";
import { validMatch } from "../fixtures/match.ts";

const row = (type: MaskRow["type"], written: string, showAs?: string): MaskRow => (showAs === undefined ? { type, written } : { type, written, showAs });
const mask1 = (text: string, rows: MaskRow[]) => maskInputs([text], rows);

describe("criterion 5: tokens", () => {
  it("are [[PERSON_n]], [[COMPANY_n]], [[SCHOOL_n]], [[OTHER_n]], numbered per type in row order", () => {
    const rows = [row("company", "Zeta One"), row("person", "Pat Sample"), row("company", "Zeta Two"), row("other", "Project Lark"), row("school", "Demo College"), row("person", "Robin Sample")];
    const r = maskInputs(["x"], rows);
    expect(r.tokens).toEqual(["[[COMPANY_1]]", "[[PERSON_1]]", "[[COMPANY_2]]", "[[OTHER_1]]", "[[SCHOOL_1]]", "[[PERSON_2]]"]);
  });
  it("the masked texts carry the tokens, and the written names are gone", () => {
    const r = maskInputs([ORIGINAL, JD], ROWS);
    expect(r.texts).toEqual([MASKED_ORIGINAL, MASKED_JD]);
    for (const t of r.texts) for (const w of WRITTEN) expect(t).not.toContain(w);
  });
  it("is pure: the same call twice gives the same masked texts and tokens", () => {
    const a = maskInputs([ORIGINAL, JD], ROWS);
    const b = maskInputs([ORIGINAL, JD], ROWS);
    expect(b.texts).toEqual(a.texts);
    expect(b.tokens).toEqual(a.tokens);
  });
});

describe("criterion 6: limits", () => {
  const many = (n: number): MaskRow[] => Array.from({ length: n }, (_, i) => row("other", `Project Name ${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26)}x`));
  it("20 rows are fine; a 21st is refused with a plain message in both languages", () => {
    expect(validateRows(many(20))).toEqual([]);
    const p = validateRows(many(21));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ index: 20, code: "too-many" });
    expect(p[0]?.message.zh).toMatch(/[一-鿿]/);
    expect(p[0]?.message.en).toMatch(/[A-Za-z]{3}/);
  });
  it('"as written" is 2 to 80 characters after trimming: 1 character and 81 characters are refused', () => {
    expect(validateRows([row("other", "Ab")])).toEqual([]);
    expect(validateRows([row("other", "北辰")])).toEqual([]);
    expect(validateRows([row("other", "x".repeat(80))])).toEqual([]);
    expect(validateRows([row("other", "  Ab  ")])).toEqual([]);
    const one = validateRows([row("other", "A")]);
    expect(one[0]).toMatchObject({ index: 0, code: "too-short" });
    expect(validateRows([row("other", "  A  ")])[0]?.code).toBe("too-short");
    expect(validateRows([row("other", "北")])[0]?.code).toBe("too-short");
    const long = validateRows([row("other", "x".repeat(81))]);
    expect(long[0]).toMatchObject({ index: 0, code: "too-long" });
    expect(long[0]?.message.zh).not.toBe(long[0]?.message.en);
  });
  it("duplicates are refused case-insensitively (after trimming), the later row is the problem", () => {
    const p = validateRows([row("company", "Acme Example"), row("school", "Other Place"), row("company", " ACME example ")]);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ index: 2, code: "duplicate" });
    expect(p[0]?.message.zh).toMatch(/[一-鿿]/);
    expect(p[0]?.message.en).toMatch(/[A-Za-z]{3}/);
  });
});

describe("criterion 7: matching", () => {
  it("longest first: 星河云科技 wins over 星河", () => {
    const rows = [row("company", "星河"), row("company", "星河云科技")];
    const r = mask1("在星河云科技工作，之前在星河实习。", rows);
    expect(r.texts[0]).toBe("在[[COMPANY_2]]工作，之前在[[COMPANY_1]]实习。");
    expect(r.counts[0]?.[0]).toBe(1);
    expect(r.counts[1]?.[0]).toBe(1);
  });
  it("CJK is a plain substring: no boundary rule", () => {
    const r = mask1("北辰示范大学附属中学，北辰示范大学。", [row("school", "北辰示范大学")]);
    expect(r.texts[0]).toBe("[[SCHOOL_1]]附属中学，[[SCHOOL_1]]。");
    expect(r.counts[0]?.[0]).toBe(2);
  });
  it('Latin is case-insensitive with boundaries: "Acme" hits "acme," and "（Acme）" and "ACME", not "Acmeville"', () => {
    const r = mask1("Acmeville is a town. We left acme, joined （Acme） and ACME.", [row("company", "Acme")]);
    expect(r.texts[0]).toBe("Acmeville is a town. We left [[COMPANY_1]], joined （[[COMPANY_1]]） and [[COMPANY_1]].");
    expect(r.counts[0]?.[0]).toBe(3);
  });
  it("a letter or digit before the match also blocks it (Unicode-aware), digits count", () => {
    const r = mask1("Hub77 Hub7x xHub7 éHub7 Hub7. (Hub7)", [row("other", "Hub7")]);
    expect(r.texts[0]).toBe("Hub77 Hub7x xHub7 éHub7 [[OTHER_1]]. ([[OTHER_1]])");
  });
  it("a Latin name that contains a space and punctuation matches whole", () => {
    const r = mask1("Joined Acme Example Ltd. in 2020; acme example ltd. again.", [row("company", "Acme Example Ltd.")]);
    expect(r.texts[0]).toBe("Joined [[COMPANY_1]] in 2020; [[COMPANY_1]] again.");
  });
  it("a name inside an already replaced longer name is not replaced twice", () => {
    const r = mask1("Acme Example Ltd and Acme Example", [row("company", "Acme Example"), row("company", "Acme Example Ltd")]);
    expect(r.texts[0]).toBe("[[COMPANY_2]] and [[COMPANY_1]]");
  });
});

describe("criterion 8: the resume and the JD are masked the same way", () => {
  it("one call masks both texts with the same tokens", () => {
    const r = maskInputs([`${COMPANY} resume`, `${COMPANY} job`], ROWS);
    expect(r.texts).toEqual(["[[COMPANY_1]] resume", "[[COMPANY_1]] job"]);
  });
});

describe("test 5: counts per row and input", () => {
  it("counts[row][input]: a name in the resume only, in the JD only, in both, and nowhere", () => {
    const rows = [row("person", PERSON), row("company", "Zeta Only"), row("company", COMPANY), row("school", "Nowhere School")];
    const r = maskInputs([`${PERSON} ${PERSON} worked at ${COMPANY}.`, "Zeta Only wants you. Zeta Only! Also Zeta Only, and Acme Example Ltd."], rows);
    expect(r.counts).toEqual([[2, 0], [0, 3], [1, 1], [0, 0]]);
  });
});

describe("test 6 / criterion 9: a token already in the input", () => {
  it.each(["[[PERSON_1]]", "[[COMPANY_2]]", "[[SCHOOL_1]]", "[[OTHER_3]]", "[[COMPANY 1]]", "text [[PERSON"])("hasTokenLike(%j) is true", (s) => {
    expect(hasTokenLike(`before ${s} after`)).toBe(true);
  });
  it("is false for ordinary text, single brackets and other double-bracket words", () => {
    for (const s of ["Alex Example, Backend Engineer", "[COMPANY_1]", "[[Notes]]", "COMPANY_1", ORIGINAL, JD]) expect(hasTokenLike(s)).toBe(false);
  });
  it("MaskInputError is an Error subclass", () => {
    const e = new MaskInputError();
    expect(e).toBeInstanceOf(Error);
    expect(e.message.length).toBeGreaterThan(5);
  });
});

describe("criterion 11: tokens in the output must be ones that were sent, written exactly", () => {
  const masked = () => maskInputs([ORIGINAL, JD], ROWS);
  it("a valid masked output has no problems", () => {
    expect(unmaskOutput(maskedOutput(), masked()).problems).toEqual([]);
  });
  it.each(NEAR_MISSES)("the near miss %s is a problem that names the path", (bad) => {
    const { problems } = unmaskOutput(withSummary(bad), masked());
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join("\n")).toContain("resume.summary");
  });
  it("a well-formed token of a type that was not sent is a problem", () => {
    const r = maskInputs([ORIGINAL], [row("person", PERSON)]);
    const { problems } = unmaskOutput(withSummary("[[SCHOOL_1]]"), r);
    expect(problems.join("\n")).toContain("resume.summary");
  });
  it("a near miss in a nested field names that path", () => {
    const o = maskedOutput();
    const b = o.resume.experience[0]?.bullets[0];
    if (b) b.text = "Built it at [COMPANY_1].";
    const { problems } = unmaskOutput(o, masked());
    expect(problems.join("\n")).toContain("resume.experience[0].bullets[0].text");
  });
});

describe("criterion 12: restore", () => {
  const masked = () => maskInputs([ORIGINAL, JD], ROWS);
  it("source fields get the written text; every other field gets showAs, else written", () => {
    const { output, problems } = unmaskOutput(maskedOutput(), masked());
    expect(problems).toEqual([]);
    expect(output).toEqual(restoredOutput());
    expect(output.resume.basics.name).toBe(PERSON); // no showAs: written
    expect(output.resume.experience[0]?.company).toBe(COMPANY_SHOW);
    expect(output.resume.education[0]?.school).toBe(SCHOOL_SHOW);
    expect(output.resume.experience[0]?.source).toContain(COMPANY);
    expect(output.resume.experience[0]?.source).not.toContain(COMPANY_SHOW);
  });
  it("every restored source is a substring of the original as typed", () => {
    const { output } = unmaskOutput(maskedOutput(), masked());
    for (const e of output.resume.experience) {
      expect(ORIGINAL).toContain(e.source);
      for (const b of e.bullets) expect(ORIGINAL).toContain(b.source);
    }
    for (const d of output.resume.education) expect(ORIGINAL).toContain(d.source);
  });
  it("the input object is not changed", () => {
    const o = maskedOutput();
    const before = JSON.stringify(o);
    unmaskOutput(o, masked());
    expect(JSON.stringify(o)).toBe(before);
  });
  it("a token used several times in one string is restored every time; empty showAs counts as not set", () => {
    const r = maskInputs(["Acme Example Ltd"], [{ type: "company", written: "Acme Example Ltd", showAs: "  " }]);
    const o = withSummary("[[COMPANY_1]] and [[COMPANY_1]]");
    expect(unmaskOutput(o, r).output.resume.summary).toBe("Backend engineer who worked at Acme Example Ltd and Acme Example Ltd.");
  });
  it("match output: quotes get the written text (they are checked against the texts), notes get showAs", () => {
    const rows: MaskRow[] = [row("company", "Acme Example Ltd", "Acme Demo")];
    const r = maskInputs(["Led payments at Acme Example Ltd."], rows);
    const m: MatchOutput = validMatch();
    m.requirements = [{ jdQuote: "x", status: "evidence", evidenceQuote: "Led payments at [[COMPANY_1]].", note: "Worked at [[COMPANY_1]]." }];
    const { output, problems } = unmaskOutput(m, r);
    expect(problems).toEqual([]);
    expect(output.requirements[0]?.evidenceQuote).toBe("Led payments at Acme Example Ltd.");
    expect(output.requirements[0]?.note).toBe("Worked at Acme Demo.");
  });
});

describe("criterion 14: a token left after the restore is a problem", () => {
  it("a showAs that itself looks like a token cannot get through", () => {
    const rows: MaskRow[] = [row("company", COMPANY, "Hub [[PERSON_5]]")];
    const r = maskInputs([ORIGINAL], rows);
    const { problems } = unmaskOutput(withSummary("[[COMPANY_1]]"), r);
    expect(problems.length).toBeGreaterThan(0);
  });
});

describe("criterion 13: fact-check on the restored output against the original as typed", () => {
  it("a showAs pair gives no red and no amber name finding", () => {
    const { output } = unmaskOutput(maskedOutput(), maskInputs([ORIGINAL, JD], ROWS));
    const f = factCheck(ORIGINAL, output, { outputLang: "en", maskRows: ROWS });
    expect(f.filter((x) => x.level === "red")).toEqual([]);
    expect(f.filter((x) => (x.kind as string) === "name")).toEqual([]);
  });
  it("without the pair the company is red unsourced (the pair is what makes it pass)", () => {
    const { output } = unmaskOutput(maskedOutput(), maskInputs([ORIGINAL, JD], ROWS));
    const f = factCheck(ORIGINAL, output, { outputLang: "en" });
    expect(f.some((x) => x.level === "red" && x.value.includes(COMPANY_SHOW))).toBe(true);
  });
  it("the school pair counts too", () => {
    const { output } = unmaskOutput(maskedOutput(), maskInputs([ORIGINAL, JD], ROWS));
    const f = factCheck(ORIGINAL, output, { outputLang: "en", maskRows: ROWS });
    expect(f.some((x) => x.value.includes(SCHOOL_SHOW) || x.value.includes(SCHOOL))).toBe(false);
  });
});
