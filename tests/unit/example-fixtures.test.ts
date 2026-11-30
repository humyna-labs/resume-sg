// resume-sg#20 (example page) criteria 1, 2 and 8 (unit): the shared fixtures of src/examples/ (created by #21 in the
// v5.2 format) gain the key phrases of each job description; rules 1 and 2 hold per case; the dictionaries hold the
// page strings and none of the fixture content. Synthetic data only.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { leafValues } from "./dict-helpers.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const en = pick(enMod, "en");
const zh = pick(zhMod, "zh");
const norm = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

// Key phrases of sample-cases.md, per case id (ids come from #21).
const KEY = {
  "backend-en": ["Java", "Kotlin", "payment", "settlement", "Kafka", "idempotent", "reliability", "mentoring", "AWS", "Kubernetes"],
  "growth-zh": ["用户增长", "首单转化", "拉新", "召回", "A/B 测试", "SQL", "跨境", "英语"],
} as const;

describe("criterion 1: each case also holds its key phrases", () => {
  it("there are exactly the two cases", () => {
    expect(SAMPLE_CASES.map((c) => c.id)).toEqual(["backend-en", "growth-zh"]);
  });
  for (const c of SAMPLE_CASES) {
    it(`${c.id}: keyPhrases is the list of sample-cases.md, and each phrase occurs in the job description`, () => {
      const kp = (c as unknown as { keyPhrases?: unknown }).keyPhrases;
      expect(Array.isArray(kp), "SampleCase.keyPhrases: string[] is missing").toBe(true);
      const list = kp as string[];
      expect(list.map((p) => p.toLowerCase())).toEqual([...KEY[c.id as keyof typeof KEY]].map((p) => p.toLowerCase()));
      for (const p of list) expect(c.jd.toLowerCase(), p).toContain(p.toLowerCase());
    });
  }
});

describe("criterion 2: rules 1 and 2 per case", () => {
  for (const c of SAMPLE_CASES) {
    it(`${c.id}: factCheck(original, output) gives no red and no amber finding`, () => {
      expect(factCheck(c.original, c.output, { outputLang: c.lang })).toEqual([]);
    });
    it(`${c.id}: every base skill and the replaced summary is listed in notIncluded`, () => {
      const listed = c.output.notIncluded.map((n) => norm(n.source)).join("\n");
      const kept = c.output.resume.skills.flatMap((s) => s.items).map((x) => x.toLowerCase());
      const line = c.original.split("\n").find((l) => /^(Skills|技能)[:：]/.test(l)) ?? "";
      const base = line.replace(/^(Skills|技能)[:：]\s*/, "").split(/[,、，]\s*/).map((x) => x.trim()).filter(Boolean);
      expect(base.length).toBeGreaterThan(3);
      for (const skill of base) {
        if (kept.includes(skill.toLowerCase())) continue;
        expect(listed, `skill ${skill} is neither kept nor in Not in this version`).toContain(skill);
      }
      const summary = c.original.split("\n").find((l) => /^(Summary|自我评价)[:：]/.test(l)) ?? "";
      const body = summary.replace(/^(Summary|自我评价)[:：]\s*/, "");
      expect(body.length).toBeGreaterThan(5);
      expect(listed).toContain(norm(body));
    });
  }
});

describe("criterion 8: all page strings are in both dictionaries, fixture content is not", () => {
  const WANT_EN = [
    "See a full example",
    "From your resume to the tailored result, every step is the same as when you use it. Click a step above to see what was filled in.",
    "Try this example",
    "Start tailoring",
    "Made-up resume and job ad · no AI call · the checks below ran live on this page",
    "English · Backend engineer",
    "Chinese · Growth",
    "◆ Example",
    "Example result",
    "Example result (no AI call)",
    "See an example ›",
    "Example",
  ];
  const WANT_ZH = [
    "看一个完整的例子",
    "从原简历到定制结果，每一步都和你自己用时一样。点上面的步骤可以看每一步填了什么。",
    "用这个例子试一试",
    "开始定制",
    "虚构的简历和职位描述 · 没有调用 AI · 核对结果是当场真实算出来的",
    "英文 · 后端工程师",
    "中文 · 增长运营",
    "◆ 示例",
    "示例结果",
    "示例结果（未调用 AI）",
    "虚构数据 · 没有调用 AI",
    "开始定制自己的简历",
    "每一条都在原简历里找到了",
    "经历条目",
    "公司和学校",
    "这些是对这份示例当场跑出来的核对结果，不是写死的。",
    "看个例子 ›",
    "示例",
  ];
  it("both dictionaries carry the page texts, keep one shape and no empty string", () => {
    const e = leafValues(en).map(norm);
    const z = leafValues(zh).map(norm);
    for (const s of WANT_EN) expect(e, s).toContain(norm(s));
    for (const s of WANT_ZH) expect(z, s).toContain(norm(s));
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const d of [en, zh]) for (const v of leafValues(d)) expect(v.trim()).not.toBe("");
  });
  it("names, companies and job-description lines of the cases are not dictionary text", () => {
    const all = [...leafValues(en), ...leafValues(zh)].join("\n");
    for (const s of ["Harborline", "Lumen Fintech", "Kestrel Pay", "青禾生活", "岚帆商城", "北岸科技"]) expect(all).not.toContain(s);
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
});
