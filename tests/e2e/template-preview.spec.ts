// resume-sg#43 (template-preview) criteria 3 and 5 (e2e): Esc, close and Tab in a real browser; no horizontal
// overflow at 390 px; screenshots of the dialog for both templates, at 1440 and 390 px, in both languages, in
// test-results/; no request leaves the page origin. No AI call is made: the wizard is walked only to step 3.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const PREVIEW = { en: /^Preview/, zh: /^预览/ } as const;
const USE = { en: /^Use this template/, zh: /^使用这个模板/ } as const;
const CLOSE = { en: /close/i, zh: /关闭/ } as const;
const NAME = { en: "Jamie Lin", zh: "林嘉明" } as const;
const TPLN = { classic: { en: /^Classic/i, zh: /^经典/ }, modern: { en: /^Modern/i, zh: /^清新/ } } as const;

async function toStep3(page: Page) {
  await page.goto("/#/app");
  await page.getByLabel(/^(Your current resume|你的原始简历)/).fill("Sam Sample, backend engineer");
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^(Job description|职位描述)/).fill("Backend engineer, payments");
  await page.getByTestId("step-next").click();
}
const watch = (page: Page) => {
  const urls: string[] = [];
  page.on("request", (q) => urls.push(q.url()));
  return urls;
};

for (const lang of ["en", "zh"] as const) {
  test.describe(`template preview, ${lang}`, () => {
    test.use({ locale: LOCALE[lang], viewport: { width: 1440, height: 900 } });

    test("Esc and the close button close it, Tab stays inside, focus returns to the Preview button", async ({ page }) => {
      await toStep3(page);
      const btn = page.getByRole("button", { name: PREVIEW[lang] }).first();
      await btn.click();
      const dlg = page.getByRole("dialog");
      await expect(dlg).toBeVisible();
      await expect(dlg).toHaveAttribute("aria-modal", "true");
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), `Tab ${i}`).toBe(true);
      }
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("Shift+Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), `Shift+Tab ${i}`).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dlg).toHaveCount(0);
      await expect(btn).toBeFocused();
      await btn.click();
      await dlg.getByRole("button", { name: CLOSE[lang] }).click();
      await expect(dlg).toHaveCount(0);
      await expect(btn).toBeFocused();
    });

    for (const tpl of ["classic", "modern"] as const) {
      for (const width of [1440, 390] as const) {
        test(`${tpl} at ${width}px: fits the screen, sample in the page, screenshot, same origin`, async ({ page, baseURL }) => {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          const urls = watch(page);
          await toStep3(page);
          await page.getByRole("button", { name: PREVIEW[lang] }).nth(tpl === "classic" ? 0 : 1).click();
          const dlg = page.getByRole("dialog");
          await expect(dlg).toBeVisible();
          await expect(dlg.locator(`[data-template="${tpl}"]`).first()).toContainText(NAME[lang]);
          await expect(dlg.getByRole("button", { name: USE[lang] })).toBeVisible();
          await expect(dlg.getByText(lang === "en" ? /Sample data · A4 · Page \d+ of \d+/ : /示例数据 · A4 · 第 \d+ 页 \/ 共 \d+ 页/)).toBeVisible();
          const box = await dlg.boundingBox();
          expect(box?.x).toBeGreaterThanOrEqual(0);
          expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          await page.screenshot({ path: `test-results/template-preview-${tpl}-${width}-${lang}.png`, fullPage: false });
          const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
          for (const u of urls) expect(u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:"), `left origin: ${u}`).toBe(true);
        });
      }
    }

    test("switching inside the dialog changes the pages, Use selects and closes", async ({ page }) => {
      await toStep3(page);
      await page.getByRole("button", { name: PREVIEW[lang] }).first().click();
      const dlg = page.getByRole("dialog");
      await expect(dlg.locator('[data-template="classic"]').first()).toBeVisible();
      await dlg.getByRole("radio", { name: TPLN.modern[lang] }).or(dlg.getByRole("tab", { name: TPLN.modern[lang] })).or(dlg.getByRole("button", { name: TPLN.modern[lang] })).first().click();
      await expect(dlg.locator('[data-template="modern"]').first()).toBeVisible();
      await dlg.getByRole("button", { name: USE[lang] }).click();
      await expect(dlg).toHaveCount(0);
      await expect(page.getByRole("radio", { name: TPLN.modern[lang] }).first()).toHaveAttribute("aria-checked", "true");
    });
  });
}
