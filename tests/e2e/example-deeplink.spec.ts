// resume-sg#73 (example deep link) criterion 7, end to end: from #/example click "Try this example", the app opens with
// step 1 filled, the address loses sample, Generate with no key shows the prepared result, and no request leaves the
// page's own origin. Screenshots in test-results/deeplink-*.png.
import { expect, test } from "@playwright/test";

const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const TRY = { en: "Try this example", zh: "用这个例子试一试" } as const;
const LABEL = { en: "Example result (no AI call)", zh: "示例结果（未调用 AI）" } as const;

for (const lang of ["en", "zh"] as const) {
  test.describe(`example deep link, ${lang}`, () => {
    test.use({ locale: LOCALE[lang] });

    test("from #/example to the app with the case loaded, then Generate shows the prepared result", async ({ page, baseURL }) => {
      const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
      const urls: string[] = [];
      page.on("request", (q) => urls.push(q.url()));
      await page.goto("/#/example");
      // #89: the link lives in the sticky example bar; check its href first
      const tryLink = page.getByTestId("example-bar").getByRole("link", { name: TRY[lang] });
      await expect(tryLink).toHaveAttribute("href", "#/app?sample=backend-en");
      await tryLink.click();
      await expect(page.getByLabel(/^(Your current resume|你的原始简历)/)).toHaveValue(/Jamie Lin — Backend Engineer/);
      await expect.poll(() => page.evaluate(() => window.location.hash)).not.toContain("sample");
      expect(await page.evaluate(() => window.location.hash)).toMatch(/^#\/app/);
      await page.screenshot({ path: `test-results/deeplink-1-filled-${lang}.png`, fullPage: true });

      await page.getByTestId("step-next").click();
      await expect(page.getByLabel(/^(Job description|职位描述)/)).toHaveValue(/Kestrel Pay/);
      await page.getByTestId("step-next").click();
      await page.getByTestId("step-next").click();
      const generate = page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ });
      await expect(generate).toBeEnabled();
      await generate.click();
      await expect(page.getByTestId("tailor-result")).toBeVisible();
      await expect(page.getByRole("main")).toContainText(LABEL[lang]);
      await page.screenshot({ path: `test-results/deeplink-2-result-${lang}.png`, fullPage: true });

      const foreign = urls.filter((u) => !(u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:")));
      expect(foreign).toEqual([]);
    });

    test("a reload after loading does not load again", async ({ page }) => {
      await page.goto("/#/app?sample=growth-zh");
      await expect(page.getByLabel(/^(Your current resume|你的原始简历)/)).toHaveValue(/王小雨/);
      await page.reload();
      expect(await page.evaluate(() => window.location.hash)).not.toContain("sample");
    });
  });
}
