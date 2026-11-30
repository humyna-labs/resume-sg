// resume-sg#20 criterion 3 (unit), updated by resume-sg#89: the 核对 / Check tab of the example page is computed at runtime
// from the fixture, never hard-coded: the green line, the red summary and the per-kind counts all come from the same
// fact-check run. The fixtures module is replaced by a copy whose first case has an added employer; the page must show
// the finding, a red summary and counts that changed, and no finding action buttons. Hooks: example-page-helpers.tsx.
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
import { checkCounts } from "../../src/examples/checkCounts.ts";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import { KINDS, T, countOf } from "./example-page-helpers.tsx";

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

for (const lang of ["en", "zh"] as const) {
  describe(`fact-check line is not hard-coded, ${lang}`, () => {
    it("a fixture with an added employer shows the finding, a red summary and changed counts, and no finding actions", () => {
      const c = SAMPLE_CASES[0];
      expect(c?.output.resume.experience.some((e) => e.company === "Phantom Corp")).toBe(true);
      if (!c) throw new Error("no case");
      const findings = factCheck(c.original, c.output, { outputLang: c.lang });
      expect(findings.length, "the doctored fixture must produce a finding").toBeGreaterThan(0);

      vi.spyOn(window.navigator, "language", "get").mockReturnValue(lang === "en" ? "en-US" : "zh-CN");
      window.location.hash = "#/example";
      render(<App />);
      const panel = within(screen.getByTestId("inspector")).getByRole("tabpanel");
      const line = screen.getByTestId("example-factcheck");
      expect(panel.contains(line)).toBe(true);
      expect(line.getAttribute("data-tone")).toBe("red");
      const text = norm(panel.textContent);
      if (lang === "zh") expect(text).not.toContain(T.zh.ok);
      expect(
        findings.some((f) => (f.value && text.includes(norm(f.value))) || (f.where && text.includes(norm(f.where)))),
        `the panel shows no finding: ${text}`,
      ).toBe(true);
      expect(panel.querySelectorAll("[data-finding-id]").length).toBeGreaterThan(0);

      // counts: equal to the count function on the doctored case, and changed against the same case without the employer
      const want = checkCounts(c.original, c.output, { outputLang: c.lang });
      const clean = structuredClone(c);
      clean.output.resume.experience = clean.output.resume.experience.filter((e) => e.id !== "e99");
      const base = checkCounts(clean.original, clean.output, { outputLang: clean.lang });
      for (const k of KINDS) expect(countOf(k), k).toEqual(want[k]);
      expect(countOf("orgs").found).toBeLessThan(countOf("orgs").checked);
      expect(countOf("orgs").checked).toBeGreaterThan(base.orgs.checked);
      expect(countOf("entries").checked).toBe(base.entries.checked + 1);

      // finding actions are hidden on the example page
      expect(within(panel).queryAllByRole("button", { name: /Keep|Remove|Put back|Add|保留|删掉|放回|加上|加入/ })).toHaveLength(0);
      expect(document.querySelectorAll('[data-finding-id] button, [data-testid^="finding-add"]')).toHaveLength(0);
    });
  });
}
