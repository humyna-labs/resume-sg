// resume-sg#76 criterion 7: the prepared MatchOutput of the two example cases (unit). Synthetic data only.
// Hook the builder must provide: each case of src/examples (SAMPLE_CASES) carries its prepared analysis as a property
// whose value is a MatchOutput (an object with a `requirements` array); the property name is free.
import { describe, expect, it } from "vitest";
import { checkMatch } from "../../src/ai/match.ts";
import type { MatchOutput } from "../../src/ai/types.ts";
import { CASES, LABEL1, LABEL2, caseByLabel } from "../fixtures/sample-cases.ts";
import { preparedMatch } from "./match-highlight-helpers.ts";

const norm = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();


describe("criterion 7: the examples carry a prepared match analysis", () => {
  it("both example cases exist", () => {
    expect(CASES.map((c) => c.id)).toEqual(["backend-en", "growth-zh"]);
  });
  for (const label of [LABEL1, LABEL2]) {
    describe(label, () => {
      it("has a MatchOutput with at least 3 evidence, 1 partial and 1 missing requirement", () => {
        const m = preparedMatch(caseByLabel(label));
        expect(m, "no MatchOutput on the case").toBeTruthy();
        const n = (s: string) => (m as MatchOutput).requirements.filter((r) => r.status === s).length;
        expect(n("evidence")).toBeGreaterThanOrEqual(3);
        expect(n("partial")).toBeGreaterThanOrEqual(1);
        expect(n("missing")).toBeGreaterThanOrEqual(1);
      });
      it("every jdQuote is verbatim from the job description and every evidenceQuote from the original resume", () => {
        const c = caseByLabel(label);
        const m = preparedMatch(c) as MatchOutput;
        expect(m).toBeTruthy();
        const items = [...m.requirements, ...m.strengths, ...m.gaps];
        expect(items.length).toBeGreaterThan(0);
        for (const it of items) expect(norm(c.jd), it.jdQuote).toContain(norm(it.jdQuote));
        const withEvidence = [...m.requirements, ...m.strengths].filter((r) => r.evidenceQuote !== undefined && r.evidenceQuote !== "");
        expect(withEvidence.length).toBeGreaterThanOrEqual(3);
        for (const r of withEvidence) expect(norm(c.original), r.evidenceQuote).toContain(norm(r.evidenceQuote as string));
        for (const r of m.requirements.filter((x) => x.status === "evidence")) expect(r.evidenceQuote, r.jdQuote).toBeTruthy();
      });
      it("checkMatch drops none of its items", () => {
        const c = caseByLabel(label);
        const m = preparedMatch(c) as MatchOutput;
        expect(m).toBeTruthy();
        const { kept, dropped } = checkMatch(c.original, c.jd, m);
        expect(dropped).toBe(0);
        expect(kept.requirements).toHaveLength(m.requirements.length);
        expect(kept.strengths).toHaveLength(m.strengths.length);
        expect(kept.gaps).toHaveLength(m.gaps.length);
        expect(kept.interviewQuestions).toHaveLength(m.interviewQuestions.length);
        expect(kept.questionsToAsk).toHaveLength(m.questionsToAsk.length);
      });
      it("the requirements follow the job description's order", () => {
        const c = caseByLabel(label);
        const m = preparedMatch(c) as MatchOutput;
        expect(m).toBeTruthy();
        const jd = norm(c.jd);
        const at = m.requirements.map((r) => jd.indexOf(norm(r.jdQuote)));
        expect(at.every((i) => i >= 0)).toBe(true);
        expect(at).toEqual([...at].sort((a, b) => a - b));
      });
    });
  }
});
