// Fixtures for resume-sg#21 (sample mode). The two cases come from the examples module the issue asks for
// (index file in the examples folder under the source tree); the expected lists below are copied from
// sample-cases.md ("What changed" and "Not in this version"). The module's export may be an array or an
// object of cases, under any name.
import type { TailorOutput } from "../../src/ai/types.ts";
import * as mod from "../../src/examples/index.ts";

export interface SampleCase {
  id: string;
  label: string;
  original: string;
  jd: string;
  mode: string;
  lang: string;
  output: TailorOutput;
}

function collect(): SampleCase[] {
  for (const v of Object.values(mod as Record<string, unknown>)) {
    if (Array.isArray(v) && v.length > 0 && typeof (v[0] as SampleCase).original === "string") return v as SampleCase[];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const vals = Object.values(v as object) as SampleCase[];
      if (vals.length >= 2 && vals.every((x) => x && typeof x === "object" && "output" in x && "original" in x)) return vals;
    }
  }
  return [];
}
export const CASES: SampleCase[] = collect();

export const LABEL1 = "英文 · 后端工程师 / English · Backend engineer";
export const LABEL2 = "中文 · 增长运营 / Chinese · Growth operations";
export const caseByLabel = (label: string): SampleCase => {
  const c = CASES.find((x) => x.label === label);
  if (!c) throw new Error(`the examples module has no case labelled ${label}`);
  return c;
};

/** Expected content of each case, from sample-cases.md. */
export const EXPECT = {
  [LABEL1]: {
    mode: "balanced",
    lang: "en",
    changes: 6,
    notIncluded: [
      "Organised the company hackathon for 60 participants.",
      "Maintained the team's wiki and onboarding pages.",
      "Wrote internal tools for log search.",
      "Supported the release of a mobile banking feature.",
      "React",
    ],
    jdLine: "Kestrel Pay — Senior Backend Engineer, Payments Platform",
    name: "Jamie Lin",
  },
  [LABEL2]: {
    mode: "results-first",
    lang: "zh",
    changes: 5,
    notIncluded: [
      "工作认真负责，学习能力强，有团队精神，性格开朗。",
      "负责公司公众号日常更新。",
      "组织部门年会。",
      "整理用户反馈，每月输出反馈报告。",
      "剪映",
    ],
    jdLine: "岚帆商城 · 增长运营经理（跨境电商）",
    name: "王小雨",
  },
} as const;
