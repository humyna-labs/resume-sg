// resume-sg#91 criteria 1-5: the token-like check only fires on forms that really look like tokens. Synthetic data only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { findTokenLike, hasTokenLike, maskInputs, unmaskOutput } from "../../src/ai/mask.ts";
import { runMatch } from "../../src/ai/match.ts";
import { runTailor } from "../../src/ai/tailor.ts";
import { sseResponse } from "../fixtures/sse.ts";
import { validMatch } from "../fixtures/match.ts";
import { FAKE_KEY, emptyOutput } from "../fixtures/tailor-flow.ts";

const wrap = (t: string) => `x ${t} y`;

describe("criterion 1: Chinese type names count only inside brackets", () => {
  it.each(["【公司1】", "［人名 1］", "[[公司_1]]", "（学校 2）", "(其他 3)", "[人名1]"])("%s is token-like", (t) => {
    expect(findTokenLike(wrap(t)).length).toBeGreaterThan(0);
    expect(hasTokenLike({ a: [wrap(t)] })).toBe(true);
  });
  it.each(["负责其他3个系统", "公司10个项目", "去了公司2年", "公司_1", "公司 1", "人名2", "学校3所", "其他 4", "人名-1"])(
    "%s is not token-like",
    (t) => {
      expect(findTokenLike(t)).toEqual([]);
      expect(hasTokenLike({ a: [t] })).toBe(false);
    },
  );
});

describe("criterion 2: English type names count in three cases only", () => {
  it.each([
    "[ COMPANY 1 ]", "［［COMPANY 1］］", "[[COMPANY_ 1]]", "(Person_2)", "（school 2）", "[other 4]", "【person 3】",
    "company_1", "Company-1", "COMPANY-1", "COMPANY - 1", "ＣＯＭＰＡＮＹ＿１", "school _ 2", "Person- 3",
    "COMPANY 1", "PERSON 2", "SCHOOL 3", "OTHER 4",
  ])("%s is token-like", (t) => {
    expect(findTokenLike(wrap(t)).length).toBeGreaterThan(0);
    expect(hasTokenLike({ a: [wrap(t)] })).toBe(true);
  });
  it.each(["and other 2 teams", "Company 1 owned it", "Other 4", "person 3", "School 2", "Person 1 said", "company 1"])(
    "%s is not token-like",
    (t) => {
      expect(findTokenLike(t)).toEqual([]);
      expect(hasTokenLike({ a: [t] })).toBe(false);
    },
  );
});

describe("criterion 3: the exemption for text found in the original inputs stays", () => {
  it("text the inputs hold is no problem, a different one is", () => {
    const m = maskInputs(["I led COMPANY 1 and Acme", "the jd"], [{ type: "company", written: "Acme" }]);
    expect(unmaskOutput({ summary: "COMPANY 1" }, m).problems).toEqual([]);
    expect(unmaskOutput({ summary: "COMPANY 2" }, m).problems.length).toBe(1);
  });
});

describe("criterion 4: unmaskOutput and the final guard use the same rule", () => {
  const sent = () => maskInputs(["Acme resume", "plain jd"], [{ type: "company", written: "Acme" }]);
  it.each(["负责其他3个系统", "公司10个项目", "去了公司2年", "and other 2 teams", "Company 1 owned it"])("%s is no problem", (t) => {
    const r = unmaskOutput({ summary: t }, sent());
    expect(r.problems).toEqual([]);
    expect((r.output as { summary: string }).summary).toBe(t);
  });
  it.each(["company_1", "COMPANY 1", "[ COMPANY 1 ]", "［［COMPANY 1］］", "[[COMPANY_ 1]]", "【公司1】", "COMPANY-1"])("%s is a problem", (t) => {
    expect(unmaskOutput({ summary: `At ${t}` }, sent()).problems.length).toBe(1);
  });
  it("exact sent tokens are still restored", () => {
    const r = unmaskOutput({ summary: "At [[COMPANY_1]]" }, sent());
    expect(r.problems).toEqual([]);
    expect(r.output).toEqual({ summary: "At Acme" });
  });
  it("hasTokenLike with the originals exempts exact text only", () => {
    expect(hasTokenLike({ a: ["COMPANY 1"] }, ["we had COMPANY 1 here"])).toBe(false);
    expect(hasTokenLike({ a: ["COMPANY 2"] }, ["we had COMPANY 1 here"])).toBe(true);
    expect(hasTokenLike({ a: ["公司3个项目"] }, ["jd"])).toBe(false);
  });
});

describe("criterion 5: with a name table, 公司3个 in the answer is accepted after one request", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const reply = (text: string) => {
    const f = vi.fn(async () => sseResponse({ text }));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const rows = [{ type: "company" as const, written: "Acme" }];
  const model = "claude-sonnet-5-5";
  it("tailoring", async () => {
    const o = emptyOutput();
    o.resume.summary = "负责公司3个项目，以及其他3个系统";
    const f = reply(JSON.stringify(o));
    const r = await runTailor({ original: "Acme resume text", jd: "jd text", lang: "en", mode: "balanced", key: FAKE_KEY, model, rows });
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).toContain("公司3个");
  });
  it("match analysis", async () => {
    const o = validMatch();
    const missing = o.requirements.find((r) => r.status === "missing");
    if (missing) missing.note = "没有 Rust，但做过公司3个项目。";
    const f = reply(JSON.stringify(o));
    const r = await runMatch({ original: "Acme resume text", jd: "jd text", lang: "en", key: FAKE_KEY, model, rows });
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).toContain("公司3个");
  });
});
