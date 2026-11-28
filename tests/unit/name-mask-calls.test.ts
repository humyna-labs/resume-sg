/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are fixed by the fixtures */
// resume-sg#49 section 6 tests 1, 2, 3, 6 and criteria 8, 11, 12, 14 at the call level (runTailor, runMatch with a mocked fetch).
//
// Contract: TailorRun and MatchRun get an optional `rows?: MaskRow[]` (src/ai/mask.ts). With rows, the call masks both texts
// through maskInputs before fenceInputs, sends tokens only, restores the parsed output with unmaskOutput and resolves with
// the RESTORED output. Near-miss tokens are validation problems (the existing single retry, then TailorInvalidError).
// A token-like string in an input rejects with MaskInputError before any request. Synthetic data only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { MaskInputError } from "../../src/ai/mask.ts";
import type { MaskRow } from "../../src/ai/mask.ts";
import { runMatch } from "../../src/ai/match.ts";
import { TailorInvalidError, runTailor } from "../../src/ai/tailor.ts";
import type { MatchOutput, TailorOutput } from "../../src/ai/types.ts";
import { sseResponse } from "../fixtures/sse.ts";
import { FAKE_KEY, emptyOutput } from "../fixtures/tailor-flow.ts";
import { validMatch } from "../fixtures/match.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ORIGINAL = [
  "陈示例 · 后端工程师",
  "工作经历",
  "后端技术负责人 · 星河示范科技有限公司 · 2021.03 – 至今",
  "- 主导清算服务重构，日终批处理从 4 小时缩短到 35 分钟",
  "教育背景",
  "北辰示范大学 · 计算机 · 2013 – 2017",
  "Alex Example kept the Acme Example Ltd ledger; not Acmeville.",
].join("\n");
const JD = "Acme Example Ltd is hiring a payments lead in Acmeville. 星河示范科技有限公司 alumni welcome.";
const ROWS: MaskRow[] = [
  { type: "person", written: "陈示例", showAs: "Alex Example" },
  { type: "company", written: "星河示范科技有限公司", showAs: "Xinghe Demo Technology Co., Ltd." },
  { type: "school", written: "北辰示范大学" },
  { type: "company", written: "Acme Example Ltd" },
  { type: "person", written: "Alex Example" },
];
// tokens by row: PERSON_1 陈示例, COMPANY_1 星河, SCHOOL_1 北辰, COMPANY_2 Acme, PERSON_2 Alex

const MODEL = "claude-sonnet-5-5";
const bodyOf = (call: unknown) => JSON.parse(String((call as [string, RequestInit])[1].body)) as { system: string; messages: { content: string }[] };
const allBody = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String((c as [string, RequestInit])[1].body));
const userOf = (f: ReturnType<typeof vi.fn>, i: number) => bodyOf(f.mock.calls[i]).messages[0]?.content ?? "";

function modelOutput(): TailorOutput {
  const o = emptyOutput();
  o.resume.basics.name = "[[PERSON_1]]";
  o.resume.summary = "Backend lead at [[COMPANY_1]], studied at [[SCHOOL_1]]; ledger for [[COMPANY_2]] by [[PERSON_2]].";
  o.resume.experience = [
    {
      id: "e1", company: "[[COMPANY_1]]", title: "Backend lead", location: "", start: "2021.03", end: "Present",
      source: "后端技术负责人 · [[COMPANY_1]] · 2021.03 – 至今",
      bullets: [{ text: "Rebuilt the settlement service at [[COMPANY_1]]", source: "- 主导清算服务重构，日终批处理从 4 小时缩短到 35 分钟" }],
    },
  ];
  o.resume.education = [{ id: "d1", school: "[[SCHOOL_1]]", degree: "Computer science", start: "2013", end: "2017", details: [], source: "[[SCHOOL_1]] · 计算机 · 2013 – 2017" }];
  return o;
}
const tailorRun = (rows: MaskRow[] | null = ROWS, original = ORIGINAL, jd = JD) =>
  runTailor({ original, jd, lang: "en", mode: "balanced", key: FAKE_KEY, model: MODEL, ...(rows ? { rows } : {}) });
const reply = (...texts: string[]) => {
  let n = 0;
  const f = vi.fn(async () => sseResponse({ text: texts[Math.min(n++, texts.length - 1)] as string }));
  vi.stubGlobal("fetch", f);
  return f;
};
const NAMES = ["陈示例", "星河示范科技有限公司", "北辰示范大学", "Acme Example Ltd", "Alex Example"];

describe("section 6 test 1: privacy of every request body", () => {
  it("tailor: neither input holds any 'as written' (or 'show as') string, in the system prompt too", async () => {
    const f = reply(JSON.stringify(modelOutput()));
    await tailorRun();
    expect(f).toHaveBeenCalledTimes(1);
    for (const body of allBody(f)) {
      for (const n of [...NAMES, "Xinghe Demo Technology"]) expect(body, n).not.toContain(n);
      expect(body).toContain("[[COMPANY_1]]");
      expect(body).toContain("[[PERSON_1]]");
    }
    // the unlisted text is sent as it is; "Acmeville" is not a hit of "Acme Example Ltd"... and not of any row
    expect(userOf(f, 0)).toContain("Acmeville");
    expect(userOf(f, 0)).toContain("后端技术负责人");
  });
  it("tailor retry: the second request is as clean as the first", async () => {
    const bad = modelOutput();
    bad.resume.summary = "x [[COMPANY 1]] y";
    const f = reply(JSON.stringify(bad), JSON.stringify(modelOutput()));
    await tailorRun();
    expect(f).toHaveBeenCalledTimes(2);
    for (const body of allBody(f)) for (const n of [...NAMES, "Xinghe Demo Technology"]) expect(body, n).not.toContain(n);
    const first = userOf(f, 0);
    const second = userOf(f, 1);
    expect(second.startsWith(first)).toBe(true);
    const appended = second.slice(first.length);
    expect(appended).toContain("resume.summary");
    expect(appended).not.toContain("COMPANY 1");
  });
  it("match analysis: neither input holds any 'as written' string", async () => {
    const f = reply(JSON.stringify(validMatch()));
    await runMatch({ original: ORIGINAL, jd: JD, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS }).catch(() => undefined);
    expect(f.mock.calls.length).toBeGreaterThanOrEqual(1);
    for (const body of allBody(f)) for (const n of [...NAMES, "Xinghe Demo Technology"]) expect(body, n).not.toContain(n);
  });
  it("criterion 8: the resume and the JD are masked the same way for tailor, its retry and match", async () => {
    const ft = reply("not json", JSON.stringify(modelOutput()));
    await tailorRun();
    const fm = reply("not json", "still not json");
    await runMatch({ original: ORIGINAL, jd: JD, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS }).catch(() => undefined);
    const resumeOf = (u: string) => /\[\[PERSON_1\]\] · 后端工程师[\s\S]*?Acmeville\./.exec(u)?.[0];
    expect(resumeOf(userOf(ft, 0))).toBeDefined();
    expect(resumeOf(userOf(ft, 0))).toBe(resumeOf(userOf(ft, 1)));
    expect(resumeOf(userOf(fm, 0))).toBe(resumeOf(userOf(ft, 0)));
    expect(userOf(ft, 0)).toContain("[[COMPANY_2]] is hiring a payments lead in Acmeville. [[COMPANY_1]] alumni welcome.");
    expect(userOf(fm, 0)).toContain("[[COMPANY_2]] is hiring a payments lead in Acmeville. [[COMPANY_1]] alumni welcome.");
  });
});

describe("section 6 test 2: round trip", () => {
  it("tokens are restored: sources get 'as written', other fields get 'show as' when set", async () => {
    reply(JSON.stringify(modelOutput()));
    const out = await tailorRun();
    expect(JSON.stringify(out)).not.toMatch(/\[\[|COMPANY_|PERSON_|SCHOOL_/);
    expect(out.resume.basics.name).toBe("Alex Example"); // 陈示例 shown as Alex Example
    expect(out.resume.summary).toBe(
      "Backend lead at Xinghe Demo Technology Co., Ltd., studied at 北辰示范大学; ledger for Acme Example Ltd by Alex Example.",
    );
    expect(out.resume.experience[0]!.company).toBe("Xinghe Demo Technology Co., Ltd.");
    expect(out.resume.experience[0]!.source).toBe("后端技术负责人 · 星河示范科技有限公司 · 2021.03 – 至今");
    expect(out.resume.education[0]!.school).toBe("北辰示范大学");
    expect(out.resume.education[0]!.source).toBe("北辰示范大学 · 计算机 · 2013 – 2017");
    // every source is still a substring of the original as typed
    expect(ORIGINAL).toContain(out.resume.experience[0]!.source);
    expect(ORIGINAL).toContain(out.resume.education[0]!.source);
  });
  it("match analysis: quotes become 'as written' (substrings of the typed texts), notes 'show as'", async () => {
    const m: MatchOutput = validMatch();
    m.requirements = [{ jdQuote: "[[COMPANY_2]] is hiring a payments lead", status: "evidence", evidenceQuote: "[[PERSON_2]] kept the [[COMPANY_2]] ledger", note: "At [[COMPANY_1]]" }];
    m.strengths = m.strengths.map((s) => ({ ...s, jdQuote: "[[COMPANY_2]] is hiring a payments lead", evidenceQuote: "[[PERSON_2]] kept the [[COMPANY_2]] ledger", note: "n", howToTell: "h" }));
    m.gaps = [{ jdQuote: "[[COMPANY_1]] alumni welcome", howToAddress: "Mention [[COMPANY_1]]" }];
    reply(JSON.stringify(m));
    const out = await runMatch({ original: ORIGINAL, jd: JD, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS });
    expect(out.requirements[0]!.jdQuote).toBe("Acme Example Ltd is hiring a payments lead");
    expect(JD).toContain(out.requirements[0]!.jdQuote);
    expect(ORIGINAL).toContain(out.requirements[0]!.evidenceQuote!);
    expect(out.requirements[0]!.note).toBe("At Xinghe Demo Technology Co., Ltd.");
    expect(out.gaps[0]!.jdQuote).toBe("星河示范科技有限公司 alumni welcome");
    expect(out.gaps[0]!.howToAddress).toBe("Mention Xinghe Demo Technology Co., Ltd.");
  });
  it("without rows nothing changes: the texts go out as they are", async () => {
    const f = reply(JSON.stringify(emptyOutput()));
    await tailorRun(null);
    expect(userOf(f, 0)).toContain("陈示例");
  });
});

describe("section 6 test 3 and criterion 11: a near-miss token is a validation problem", () => {
  const near = ["[[COMPANY 1]]", "[COMPANY_1]", "COMPANY_1", "[[公司_1]]", "[[COMPANY_9]]"];
  it.each(near)("%s: one retry, then the result when the second answer is clean", async (bad) => {
    const o = modelOutput();
    o.resume.experience[0]!.company = bad;
    const f = reply(JSON.stringify(o), JSON.stringify(modelOutput()));
    const out = await tailorRun();
    expect(f).toHaveBeenCalledTimes(2);
    expect(userOf(f, 1).slice(userOf(f, 0).length)).toContain("resume.experience[0].company");
    expect(out.resume.experience[0]!.company).toBe("Xinghe Demo Technology Co., Ltd.");
  });
  it.each(near)("%s twice: TailorInvalidError, two requests, nothing returned", async (bad) => {
    const o = modelOutput();
    o.resume.summary = `Worked at ${bad}`;
    const f = reply(JSON.stringify(o));
    await expect(tailorRun()).rejects.toBeInstanceOf(TailorInvalidError);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("match analysis follows the same path: a near miss twice is the invalid-output error", async () => {
    const m = validMatch();
    m.requirements[0]!.note = "At [[COMPANY 1]]";
    const f = reply(JSON.stringify(m));
    await expect(runMatch({ original: ORIGINAL, jd: JD, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS })).rejects.toBeInstanceOf(TailorInvalidError);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("a token whose type was not sent is a problem too", async () => {
    const o = modelOutput();
    o.resume.summary = "[[OTHER_1]]";
    const f = reply(JSON.stringify(o));
    await expect(tailorRun()).rejects.toBeInstanceOf(TailorInvalidError);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("criterion 14: the final guard", () => {
  it("a token-like string that survives the restore (a 'show as' that looks like a token) is the invalid-output error", async () => {
    reply(JSON.stringify(modelOutput()));
    const rows: MaskRow[] = [{ type: "company", written: "星河示范科技有限公司", showAs: "[[COMPANY_1]]" }];
    await expect(tailorRun(rows, ORIGINAL, JD)).rejects.toBeInstanceOf(TailorInvalidError);
  });
});

describe("section 6 test 6 and criterion 9: a token pattern in an input is refused before sending", () => {
  it.each(["[[COMPANY_1]]", "[[PERSON_4]]", "[[SCHOOL_1]]", "[[OTHER_1]]"])("tailor: %s in the resume", async (bad) => {
    const f = reply(JSON.stringify(emptyOutput()));
    await expect(tailorRun(ROWS, `${ORIGINAL}\n${bad}`, JD)).rejects.toBeInstanceOf(MaskInputError);
    expect(f).not.toHaveBeenCalled();
  });
  it("tailor: in the JD", async () => {
    const f = reply(JSON.stringify(emptyOutput()));
    await expect(tailorRun(ROWS, ORIGINAL, `${JD} [[COMPANY_1]]`)).rejects.toBeInstanceOf(MaskInputError);
    expect(f).not.toHaveBeenCalled();
  });
  it("match analysis: in either text", async () => {
    const f = reply(JSON.stringify(validMatch()));
    await expect(runMatch({ original: `${ORIGINAL} [[PERSON_1]]`, jd: JD, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS })).rejects.toBeInstanceOf(MaskInputError);
    await expect(runMatch({ original: ORIGINAL, jd: `${JD} [[OTHER_1]]`, lang: "en", key: FAKE_KEY, model: MODEL, rows: ROWS })).rejects.toBeInstanceOf(MaskInputError);
    expect(f).not.toHaveBeenCalled();
  });
});
