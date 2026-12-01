import { expect, test } from "@playwright/test";

// resume-sg#102 (brief v12 section 1): the How it works page, desktop 1440 and phone 390. Synthetic data only.
// Screenshots go to test-results/v12/ for the PR comment (compare with v12-how.png and v12-phones.png).

const WIDTHS = { 1440: 900, 390: 844 } as const;
const LANGS = ["en", "zh"] as const;
const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const H1 = {
  en: "Five steps to a resume that fits the job.",
  zh: "五步，得到一份对口的简历。",
};
const TAG = { en: "Needs an Anthropic key", zh: "需要 Anthropic key" };
const CMP_ROWS = 6;

for (const lang of LANGS) {
  test.describe(`How it works v12, ${lang}`, () => {
    test.use({ locale: LOCALE[lang] });

    for (const width of [1440, 390] as const) {
      test(`${width}: h1, five steps, six comparison rows, no horizontal scroll, screenshot`, async ({ page, baseURL }) => {
        const urls: string[] = [];
        page.on("request", (q) => urls.push(q.url()));
        await page.setViewportSize({ width, height: WIDTHS[width] });
        await page.goto("/#/how-it-works");
        const h1 = page.getByRole("heading", { level: 1 });
        await expect(h1).toHaveCount(1);
        await expect(h1).toHaveText(H1[lang]);
        const main = page.getByRole("main");
        await expect(main.locator("ol > li")).toHaveCount(5);
        await expect(main.locator("ol > li").nth(3)).toContainText(TAG[lang]);
        await expect(main.locator("img")).toHaveCount(0);
        // six comparison rows, in the DOM at both widths (the phone shows them as cards)
        await expect(main.locator("table tbody tr")).toHaveCount(CMP_ROWS);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
        for (const u of urls) if (!u.startsWith("data:") && !u.startsWith("blob:")) expect(u.startsWith(origin)).toBe(true);
        expect(urls.filter((u) => /\.(svg|png|jpe?g|gif|webp|woff2?)(\?|$)/i.test(u) && !/favicon/.test(u))).toEqual([]);
        await page.screenshot({ path: `test-results/v12/how-${lang}-${width}.png`, fullPage: true });
      });
    }

    test("1440: h1 is 56 px / 700, the step list is at most 820 px wide, numerals are 40 px grey", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/#/how-it-works");
      const h1 = page.getByRole("heading", { level: 1 });
      const s = await h1.evaluate((e) => {
        const c = getComputedStyle(e);
        return { size: c.fontSize, weight: c.fontWeight, ls: c.letterSpacing, align: c.textAlign };
      });
      expect(s.size).toBe("56px");
      expect(s.weight).toBe("700");
      expect(parseFloat(s.ls)).toBeCloseTo(-0.02 * 56, 1);
      expect(s.align).toBe("center");
      const ol = page.getByRole("main").locator("ol").first();
      const box = await ol.boundingBox();
      expect(box?.width ?? 0).toBeLessThanOrEqual(820);
      expect(box?.width ?? 0).toBeGreaterThan(600);
      const numeral = await ol.locator("li").first().evaluate((li) => {
        const hit = Array.from(li.querySelectorAll("*"))
          .map((e) => getComputedStyle(e))
          .find((c) => c.fontSize === "40px");
        return hit ? { weight: hit.fontWeight, color: hit.color } : null;
      });
      expect(numeral, "a 40 px numeral in step 1").not.toBeNull();
      expect(numeral?.weight).toBe("700");
      expect(numeral?.color).toBe("rgb(199, 199, 204)");
    });

    test("390: the step numerals shrink to 28 px and the comparison becomes cards", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/#/how-it-works");
      const ol = page.getByRole("main").locator("ol").first();
      const has28 = await ol.locator("li").first().evaluate((li) =>
        Array.from(li.querySelectorAll("*")).some((e) => getComputedStyle(e).fontSize === "28px"),
      );
      expect(has28, "a 28 px numeral in step 1").toBe(true);
      // the table header row is not shown as a three-column header on a phone
      const head = page.getByRole("main").locator("table thead").first();
      expect(await head.evaluate((e) => getComputedStyle(e).display === "none" || e.getBoundingClientRect().height === 0)).toBe(true);
      // every row is one block as wide as the content, not a table row of three cells side by side
      const rows = page.getByRole("main").locator("table tbody tr");
      for (let i = 0; i < CMP_ROWS; i++) {
        const cells = await rows.nth(i).evaluate((tr) => Array.from(tr.children).map((c) => c.getBoundingClientRect().top));
        expect(new Set(cells.map((t) => Math.round(t))).size, `row ${i} cells stacked`).toBeGreaterThan(1);
      }
    });

    test("390: the example links lead to #/example", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/#/how-it-works");
      const link = page.getByRole("main").locator('a[href="#/example"]').first();
      await link.click();
      await expect(page).toHaveURL(/#\/example/);
    });
  });
}
