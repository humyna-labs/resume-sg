// resume-sg#76 criterion 10 (e2e): the match tab of an example result with no key, at 1440 px wide, in both UI languages.
// No key, no request except the page's own files; the prepared analysis is shown at once; a screenshot goes to test-results/.
// Hooks: tests/unit/match-highlight.test.tsx (data-testid="match-req", data-status, match-count-*).
import { expect, test } from "@playwright/test";

const L = {
  en: { locale: "en-US", trigger: /^Try an example/, pick: /English · Backend engineer/, gen: /^Generate tailored resume$/, tab: /Match analysis/, label: "Example result (no AI call)", from: "From your resume", notFound: "Not found in your original resume" },
  zh: { locale: "zh-CN", trigger: /^用示例试试/, pick: /中文 · 增长运营/, gen: /^生成定制简历$/, tab: /匹配分析/, label: "示例结果（未调用 AI）", from: "你的原文", notFound: "原简历里没有找到相关内容" },
} as const;

for (const lang of ["en", "zh"] as const) {
  test.describe(`match highlight ${lang} 1440px`, () => {
    test.use({ locale: L[lang].locale, viewport: { width: 1440, height: 900 } });

    test("criterion 10: the prepared analysis, no request, screenshot at 1440 px", async ({ page, baseURL }) => {
      const c = L[lang];
      const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
      const urls: string[] = [];
      page.on("request", (q) => urls.push(q.url()));
      await page.goto("/#/app");
      await page.getByRole("button", { name: c.trigger }).click();
      await page.getByText(c.pick).first().click();
      await page.getByTestId("step-next").click();
      await page.getByTestId("step-next").click();
      await page.getByTestId("step-next").click();
      await page.getByRole("button", { name: c.gen }).click();
      await expect(page.getByTestId("tailor-result")).toBeVisible();

      await page.getByRole("tab", { name: c.tab }).click();
      const panel = page.getByRole("tabpanel");
      await expect(panel).toContainText(c.label);
      await expect(panel.getByTestId("match-req").first()).toBeVisible();
      expect(await panel.locator('[data-testid="match-req"][data-status="evidence"]').count()).toBeGreaterThanOrEqual(3);
      expect(await panel.locator('[data-testid="match-req"][data-status="partial"]').count()).toBeGreaterThanOrEqual(1);
      // resume-sg#81: growth-zh has no missing requirement; backend-en keeps its real one
      const missing = await panel.locator('[data-testid="match-req"][data-status="missing"]').count();
      if (lang === "en") expect(missing).toBeGreaterThanOrEqual(1);
      else expect(missing).toBe(0);
      await expect(panel).toContainText(c.from);
      if (lang === "en") await expect(panel).toContainText(c.notFound);
      await expect(panel.locator("mark").first()).toBeVisible();
      // the three state bars are drawn (a non-zero, state-coloured left border) and differ from each other
      const bars = await panel.getByTestId("match-req").evaluateAll((els) =>
        els.map((e) => ({ status: e.getAttribute("data-status"), w: getComputedStyle(e).borderLeftWidth, colour: getComputedStyle(e).borderLeftColor })),
      );
      for (const b of bars) expect(parseFloat(b.w), `bar of ${b.status}`).toBeGreaterThan(0);
      const present = lang === "en" ? ["evidence", "partial", "missing"] : ["evidence", "partial"];
      const colours = new Set(present.map((s) => bars.find((b) => b.status === s)?.colour));
      expect(colours.size).toBe(present.length);
      await page.screenshot({ path: `test-results/match-highlight-${lang}-1440.png`, fullPage: true });

      const foreign = urls.filter((u) => !(u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:")));
      expect(foreign).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  });
}
