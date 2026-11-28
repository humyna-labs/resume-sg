// resume-sg#20 criterion 3 (unit): the fact-check line of the page is computed at runtime from the fixture, never a
// hard-coded badge. The fixtures module is replaced by a copy whose first case has an added employer; the page must
// show the finding instead of "nothing added". Hook: data-testid="example-factcheck".
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";

vi.mock("../../src/examples/index.ts", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../../src/examples/index.ts")>();
  const cases = structuredClone(orig.SAMPLE_CASES);
  const first = cases[0];
  if (first) {
    first.output.resume.experience.push({
      id: "e99",
      company: "Phantom Corp",
      title: "Chief Fiction Officer",
      location: "",
      start: "Jan 2020",
      end: "Dec 2020",
      source: "Phantom Corp — Chief Fiction Officer — Jan 2020 – Dec 2020",
      bullets: [],
    });
  }
  return { ...orig, SAMPLE_CASES: cases };
});

import { App } from "../../src/App.tsx";
import { SAMPLE_CASES } from "../../src/examples/index.ts";

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const CLEAN = { en: "Employers, titles, dates, degrees and numbers checked: nothing added", zh: "公司、职位、日期、学历和数字已核对：没有新增内容" };

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

for (const lang of ["en", "zh"] as const) {
  describe(`fact-check line is not hard-coded, ${lang}`, () => {
    it("a fixture with an added employer shows the finding and not the clean sentence", () => {
      const c = SAMPLE_CASES[0];
      expect(c?.output.resume.experience.some((e) => e.company === "Phantom Corp")).toBe(true);
      if (!c) throw new Error("no case");
      const findings = factCheck(c.original, c.output, { outputLang: c.lang });
      expect(findings.length, "the doctored fixture must produce a finding").toBeGreaterThan(0);

      vi.spyOn(window.navigator, "language", "get").mockReturnValue(lang === "en" ? "en-US" : "zh-CN");
      window.location.hash = "#/example";
      render(<App />);
      const line = norm(within(screen.getByRole("main")).getByTestId("example-factcheck").textContent);
      expect(line).not.toContain(CLEAN[lang]);
      expect(line.length).toBeGreaterThan(0);
      expect(findings.some((f) => (f.value && line.includes(norm(f.value))) || (f.where && line.includes(norm(f.where)))), `the line shows no finding: ${line}`).toBe(true);
    });
  });
}
