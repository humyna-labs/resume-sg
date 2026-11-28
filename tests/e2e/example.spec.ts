// resume-sg#20 (example page) criteria 4, 6 and 7 (e2e). No key, no AI call: every request must go to the page's own
// origin (data: and blob: are allowed), never to api.anthropic.com. Hooks as in tests/unit/example-page.test.tsx:
// data-testid example-original / example-pagecount, [data-template="classic"] and [data-page].
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const LABEL = ["英文 · 后端工程师 / English · Backend engineer", "中文 · 增长运营 / Chinese · Growth operations"] as const;
const NAME = ["Jamie Lin", "王小雨"] as const;
const H2 = { en: "See it work on an example", zh: "看一个完整的例子" } as const;

const watch = (page: Page) => {
  const urls: string[] = [];
  page.on("request", (q) => urls.push(q.url()));
  return urls;
};
function expectSameOrigin(urls: string[], baseURL: string | undefined) {
  const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
  for (const u of urls) {
    expect(u.includes("api.anthropic.com"), `request to Anthropic: ${u}`).toBe(false);
    expect(u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:"), `left origin: ${u}`).toBe(true);
  }
}
const choose = async (page: Page, i: 0 | 1) => {
  const main = page.getByRole("main");
  await main
    .getByRole("radio", { name: LABEL[i], exact: true })
    .or(main.getByRole("tab", { name: LABEL[i], exact: true }))
    .or(main.getByRole("button", { name: LABEL[i], exact: true }))
    .first()
    .click();
};

for (const lang of ["en", "zh"] as const) {
  test.describe(`example page, ${lang}`, () => {
    test.use({ locale: LOCALE[lang] });

    test("#/example opens directly and on reload, with no foreign request", async ({ page, baseURL }) => {
      const urls = watch(page);
      await page.goto("/#/example");
      await expect(page.getByRole("heading", { level: 2, name: H2[lang] })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await page.reload();
      await expect(page.getByRole("heading", { level: 2, name: H2[lang] })).toBeVisible();
      await choose(page, 1);
      await expect(page.getByRole("main")).toContainText(NAME[1]);
      expectSameOrigin(urls, baseURL);
    });

    for (const [i, sel] of [0, 1].entries()) {
      test(`case ${i + 1}: the tailored resume is one Classic A4 page, page count 1`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto("/#/example");
        if (sel === 1) await choose(page, 1);
        const tpl = page.getByRole("main").locator('[data-template="classic"]');
        await expect(tpl).toHaveCount(1);
        await expect(tpl).toContainText(NAME[sel as 0 | 1]);
        const pages = tpl.locator("[data-page]");
        await expect(pages).toHaveCount(1);
        const box = await pages.first().evaluate((el) => {
          const cs = getComputedStyle(el);
          return { w: parseFloat(cs.width), h: parseFloat(cs.height) };
        });
        expect(box.w).toBeCloseTo(794, 0);
        expect(box.h).toBeLessThanOrEqual(1123);
        await expect(page.getByTestId("example-pagecount")).toContainText("1");
        expect(Number((await page.getByTestId("example-pagecount").innerText()).replace(/\D+/g, " ").trim().split(" ")[0])).toBe(1);
      });
    }

    for (const width of [1440, 390] as const) {
      test(`screenshot at ${width}px, scaled to fit, no overflow, same origin`, async ({ page, baseURL }) => {
        const urls = watch(page);
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto("/#/example");
        await expect(page.getByRole("heading", { level: 2, name: H2[lang] })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const tpl = page.getByRole("main").locator('[data-template="classic"]');
        const b = await tpl.boundingBox();
        expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual(width + 1); // the A4 page is scaled to the column
        await page.screenshot({ path: `test-results/example-${width}-${lang}.png`, fullPage: true });
        await choose(page, 1);
        await page.screenshot({ path: `test-results/example-case2-${width}-${lang}.png`, fullPage: true });
        expectSameOrigin(urls, baseURL);
      });
    }

    test("original resume: open at 1440, collapsed by default at 390 and opened by its toggle", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/#/example");
      await expect(page.getByTestId("example-original")).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/#/example");
      await page.reload();
      await expect(page.getByTestId("example-original")).toBeHidden();
      const toggle = page.getByRole("main").locator("summary, button[aria-expanded]").first();
      await toggle.click();
      await expect(page.getByTestId("example-original")).toBeVisible();
    });

    test("no horizontal overflow at 360px, in both cases", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto("/#/example");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
      await choose(page, 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      await page.screenshot({ path: `test-results/example-360-${lang}.png`, fullPage: true });
    });
  });
}
