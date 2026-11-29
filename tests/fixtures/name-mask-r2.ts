// Fixtures for resume-sg#85 (name mask round 2). Synthetic names only.
import type { MaskRow } from "../../src/ai/mask.ts";
import { validOutput } from "./tailor-flow.ts";

export const SLOT = "jd2cv.session";
export const MODEL = "claude-sonnet-5-5";

/** Latin names next to Han, in full width, with a no-break space and a newline. */
export const R2_RESUME = "任职Acme公司，负责支付。\nＺｏｅ Example 在 Acme Pte Ltd 工作。\n推荐人：陈示例。";
export const R2_JD = "Acme\nPte Ltd 招聘支付负责人，联系Ａｃｍｅ。ＺＯＥ　example 欢迎你。";
export const R2_ROWS: MaskRow[] = [
  { type: "company", written: "Acme Pte Ltd" },
  { type: "company", written: "Acme" },
  { type: "person", written: "Ｚｏｅ Example" },
  { type: "person", written: "陈示例" },
];
/** Strings that must never appear in a request built from R2_RESUME, R2_JD and R2_ROWS. */
export const R2_FORBIDDEN = /acme|ａｃｍｅ|zoe\s*example|ｚｏｅ|陈示例/i;

/** A saved session at step 5 with a result, the name table `rows` and, optionally, `result.base.rows`. */
export function seedSession(opts: { rows?: MaskRow[]; baseRows?: MaskRow[]; original?: string; jd?: string } = {}): void {
  const original = opts.original ?? R2_RESUME;
  const jd = opts.jd ?? R2_JD;
  const base: Record<string, unknown> = { original, jd, lang: "en", mode: "balanced", model: MODEL };
  if (opts.baseRows) base["rows"] = opts.baseRows;
  const session = {
    version: 1,
    savedAt: Date.now(),
    original,
    jd,
    options: { template: "classic", lang: "en", mode: "balanced", model: MODEL },
    step: 5,
    ...(opts.rows ? { rows: opts.rows } : {}),
    result: { output: validOutput(), decisions: {}, generatedAt: Date.now(), base },
  };
  sessionStorage.setItem(SLOT, JSON.stringify(session));
}

export const MSG = {
  en: {
    notSent: (n: number) =>
      `Not sent: the name in row ${n} of the name table was not fully replaced. Check how it is written in the resume or the job description.`,
    invalid: (n: number, reason: string) => `Row ${n} of the name table is not valid: ${reason} Fix or delete it to continue.`,
    single: "A single character is easily replaced by mistake; write the full name.",
    twenty: "At most 20 rows.",
  },
  zh: {
    notSent: (n: number) => `没有发送：名称表第 ${n} 行的名字没有替换干净，请检查它在简历或职位描述里的写法。`,
    invalid: (n: number, reason: string) => `名称表第 ${n} 行无效：${reason} 改好或删掉这一行才能继续。`,
    single: "单字容易误替换，请填写完整名称。",
    twenty: "最多 20 行。",
  },
} as const;
