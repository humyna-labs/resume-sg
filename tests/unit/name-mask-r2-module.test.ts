// resume-sg#85 criteria 1-4, 6 (message), 8, 9 and 7 (store part): src/ai/mask.ts and src/privacy/sessionStore.ts. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MaskInputError, checkRow, findTokenLike, hasTokenLike, maskInputs, unmaskOutput } from "../../src/ai/mask.ts";
import type { MaskRow, MaskType } from "../../src/ai/mask.ts";
import { clearSession, loadSession, saveSession } from "../../src/privacy/sessionStore.ts";
import { clearKey } from "../../src/security/keyStore.ts";
import { MSG, SLOT } from "../fixtures/name-mask-r2.ts";
import { validOutput } from "../fixtures/tailor-flow.ts";

const mask = (text: string, written: string, type: MaskType = "company") => maskInputs([text], [{ type, written }]).texts[0];

describe("criterion 1: boundaries look at Latin letters and digits only; Han is not a boundary", () => {
  it("任职Acme公司 with the row Acme is masked", () => {
    expect(mask("任职Acme公司", "Acme")).toBe("任职[[COMPANY_1]]公司");
  });
  it.each(["Acmeville", "xAcme", "Acme2", "1Acme", "Acmeｘ", "ｘAcme", "Acme２"])("%s stays unmasked", (t) => {
    expect(mask(t, "Acme")).toBe(t);
  });
  it("other punctuation and Han on either side are boundaries", () => {
    expect(mask("（Acme）、Acme。", "Acme")).toBe("（[[COMPANY_1]]）、[[COMPANY_1]]。");
  });
  it("a name without Latin letters or digits is a plain substring", () => {
    expect(mask("在星河示范科技有限公司工作", "星河示范科技有限公司")).toBe("在[[COMPANY_1]]工作");
  });
});

describe("criterion 2: full width and half width match each other; only the span is replaced", () => {
  it("the row Acme masks Ａｃｍｅ", () => {
    expect(mask("任职Ａｃｍｅ公司", "Acme")).toBe("任职[[COMPANY_1]]公司");
  });
  it("the row Ａｃｍｅ masks Acme", () => {
    expect(mask("Acme hires", "Ａｃｍｅ")).toBe("[[COMPANY_1]] hires");
  });
  it("digits match across widths in both directions", () => {
    expect(mask("Ａｃｍｅ２ 公司", "Acme2")).toBe("[[COMPANY_1]] 公司");
    expect(mask("Acme2 公司", "Ａｃｍｅ２")).toBe("[[COMPANY_1]] 公司");
  });
  it("everything else keeps its width", () => {
    expect(mask("（Ａｃｍｅ）　Ｂｏｂ，Acme！", "Acme")).toBe("（[[COMPANY_1]]）　Ｂｏｂ，[[COMPANY_1]]！");
  });
  it("a longer full-width word around the name is a boundary violation", () => {
    expect(mask("ＡｃｍｅＶｉｌｌｅ", "Acme")).toBe("ＡｃｍｅＶｉｌｌｅ");
  });
});

describe("criterion 3: any run of whitespace matches where the name has whitespace", () => {
  it.each([
    ["a space", "Acme Pte Ltd"],
    ["a newline", "Acme\nPte Ltd"],
    ["a no-break space", "Acme Pte Ltd"],
    ["an ideographic space", "Acme　Pte　Ltd"],
    ["a tab and a run", "Acme\t\t Pte  Ltd"],
    ["CRLF", "Acme\r\nPte Ltd"],
  ])("%s", (_n, text) => {
    expect(mask(`at ${text} now`, "Acme Pte Ltd")).toBe("at [[COMPANY_1]] now");
  });
  it("a row typed with a no-break space matches a plain space", () => {
    expect(mask("at Acme Pte Ltd now", "Acme Pte Ltd")).toBe("at [[COMPANY_1]] now");
  });
  it("whitespace between words is still required", () => {
    expect(mask("AcmePte Ltd", "Acme Pte Ltd")).toBe("AcmePte Ltd");
  });
});

describe("criterion 4: NFC on both sides", () => {
  const NFC = "José";
  const NFD = "José";
  it("a row in NFD masks the NFC text", () => {
    expect(mask(`${NFC} Lee`, NFD, "person")).toBe("[[PERSON_1]] Lee");
  });
  it("a row in NFC masks the NFD text", () => {
    expect(mask(`${NFD} Lee`, NFC, "person")).toBe("[[PERSON_1]] Lee");
  });
  it("the row in NFD and the text in NFD", () => {
    expect(mask(`${NFD} Lee`, NFD, "person")).toBe("[[PERSON_1]] Lee");
  });
  it("restoring a quote gives text that is in the NFC input", () => {
    const rows: MaskRow[] = [{ type: "person", written: NFC }];
    const m = maskInputs([`${NFD} Lee built it`], rows);
    expect(m.texts[0]).toBe("[[PERSON_1]] Lee built it");
    const { output } = unmaskOutput({ source: "[[PERSON_1]] Lee built it" }, m) as { output: { source: string } };
    expect(output.source.normalize("NFC")).toBe(`${NFC} Lee built it`);
  });
});

describe("criterion 6: the one-character message", () => {
  it("is the new plain text in both languages", () => {
    const p = checkRow({ type: "other", written: "A" }, []);
    expect(p?.en).toBe(MSG.en.single);
    expect(p?.zh).toBe(MSG.zh.single);
    expect(checkRow({ type: "other", written: " 陈 " }, [])?.zh).toBe(MSG.zh.single);
  });
  it("checkRow still refuses a blank row, and accepts two characters", () => {
    expect(checkRow({ type: "other", written: "   " }, [])).not.toBeNull();
    expect(checkRow({ type: "other", written: "AB" }, [])).toBeNull();
  });
});

describe("criterion 8 (#91 rule): token-like = bracketed, or joined by _ or -, or upper case with a space; NFKC; any bracket width", () => {
  const LIKE = [
    "company_1", "［［COMPANY 1］］", "[ COMPANY 1 ]", "[[COMPANY_ 1]]", "COMPANY-1", "【公司1】", "（school 2）", "[[person_3]]",
    "COMPANY 1", "Company-1", "COMPANY - 1", "(Person_2)", "［人名 1］", "ＣＯＭＰＡＮＹ＿１",
  ];
  it.each(LIKE)("findTokenLike and hasTokenLike see %s", (t) => {
    expect(findTokenLike(`x ${t} y`).length).toBeGreaterThan(0);
    expect(hasTokenLike({ a: [`x ${t} y`] })).toBe(true);
  });
  it.each([
    "company", "[[note]]", "[1]", "COMPANY_", "companies 1", "ordinary text 12",
    "Other 4", "负责其他3个系统", "公司10个项目", "去了公司2年", "and other 2 teams", "Company 1 owned it",
  ])("%s is not token-like", (t) => {
    expect(findTokenLike(t)).toEqual([]);
  });
  const sent = (originals: string[]) => maskInputs(originals, [{ type: "company", written: "Acme" }]);
  it.each(LIKE)("unmaskOutput: %s is a problem when the inputs do not hold it", (t) => {
    const r = unmaskOutput({ summary: `At ${t}` }, sent(["Acme resume", "plain jd"]));
    expect(r.problems.length).toBe(1);
  });
  it("it is not a problem when the original inputs hold that very text", () => {
    const m = sent(["I worked on company_1 and Acme", "the jd"]);
    expect(unmaskOutput({ summary: "company_1" }, m).problems).toEqual([]);
    expect(unmaskOutput({ summary: "company_2" }, m).problems.length).toBe(1);
  });
  it("exact tokens that were sent are restored as before", () => {
    const m = sent(["Acme resume", "jd"]);
    const r = unmaskOutput({ summary: "At [[COMPANY_1]]" }, m);
    expect(r.problems).toEqual([]);
    expect(r.output).toEqual({ summary: "At Acme" });
  });
});

describe("criterion 9: inputs that open a token are refused", () => {
  const rows: MaskRow[] = [{ type: "company", written: "Acme" }];
  it.each(["[[company", "[[ Person_1]]", "[[ school 2", "[[Other", "[[  COMPANY_1]]", "x [[person"])("%s throws MaskInputError", (bad) => {
    expect(() => maskInputs([`a ${bad}`, "jd"], rows)).toThrow(MaskInputError);
    expect(() => maskInputs(["resume", `a ${bad}`], rows)).toThrow(MaskInputError);
  });
  it.each(["[[note]]", "[1]", "[[ note ]]", "[ company ]"])("%s is accepted", (ok) => {
    expect(() => maskInputs([`a ${ok}`, "jd"], rows)).not.toThrow();
  });
});

describe("criterion 7 (store): result.base.rows", () => {
  type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const entry = (baseRows?: unknown): Raw => ({
    version: 1,
    savedAt: Date.now(),
    original: "a",
    jd: "b",
    options: { template: "classic", lang: "en", mode: "balanced", model: "claude-sonnet-5-5" },
    step: 5,
    result: {
      output: validOutput(), decisions: {}, generatedAt: Date.now(),
      base: { original: "a", jd: "b", lang: "en", mode: "balanced", model: "claude-sonnet-5-5", ...(baseRows === undefined ? {} : { rows: baseRows }) },
    },
  });
  beforeEach(() => {
    sessionStorage.clear();
    clearKey();
  });
  afterEach(() => {
    clearSession();
    clearKey();
  });
  it("valid rows are saved and loaded", () => {
    const rows = [{ type: "company", written: "Acme", showAs: "Acme Corp" }, { type: "person", written: "陈示例" }];
    saveSession(entry(rows) as never);
    expect((loadSession() as unknown as Raw).result.base.rows).toEqual(rows);
  });
  it("a result without base.rows stays valid", () => {
    saveSession(entry() as never);
    expect(loadSession()).not.toBeNull();
  });
  it.each<[string, unknown]>([
    ["not an array", "Acme"],
    ["a bad type", [{ type: "city", written: "Acme" }]],
    ["an extra key", [{ type: "company", written: "Acme", extra: 1 }]],
    ["a non-string written", [{ type: "company", written: 5 }]],
    ["21 rows", Array.from({ length: 21 }, (_, i) => ({ type: "other", written: `Demo ${i}` }))],
  ])("an entry whose base.rows is %s is rejected and removed", (_n, rows) => {
    sessionStorage.setItem(SLOT, JSON.stringify(entry(rows)));
    expect(loadSession()).toBeNull();
    expect(sessionStorage.getItem(SLOT)).toBeNull();
  });
});
