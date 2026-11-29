// resume-sg#84 criterion 4 end to end: two pages of one browser context share localStorage, so a key removed in the
// second page must be cleared in the first one at once, with the message of the issue (en and zh).
import { expect, test } from "@playwright/test";
import { walkToStep4 } from "./flow-helpers.ts";

const KEY = "sk-ant-fakekey-abcd3f9a";
const SLOT = "jd2cv.apiKey";
const REMEMBER = { en: "Remember on this device", zh: "在这台设备上记住" };
const KEY_LABEL = { en: /^Anthropic API key/, zh: /^Anthropic API key/ };
const MSG = {
  en: "Your API key was removed in another tab, so it was cleared here too.",
  zh: "API key 已在另一个标签页里删除，这里也已清除。",
};

for (const lang of ["en", "zh"] as const) {
  test.describe(`two tabs ${lang}`, () => {
    test.use({ locale: lang === "zh" ? "zh-CN" : "en-US" });

    async function rememberedKeyOnPage1(context: import("@playwright/test").BrowserContext) {
      const page1 = await context.newPage();
      await page1.goto("/#/app");
      await walkToStep4(page1, "Sam Sample", "Any job");
      await page1.getByLabel(KEY_LABEL[lang]).fill(KEY);
      await page1.getByLabel(REMEMBER[lang]).check();
      await expect.poll(() => page1.evaluate((s) => localStorage.getItem(s), SLOT)).toBe(KEY);
      const page2 = await context.newPage();
      await page2.goto("/#/app");
      return { page1, page2 };
    }

    test("removeItem in the other tab clears the key here and shows the message", async ({ context }) => {
      const { page1, page2 } = await rememberedKeyOnPage1(context);
      await page2.evaluate((s) => localStorage.removeItem(s), SLOT);
      await expect(page1.getByRole("main")).toContainText(MSG[lang]);
      await expect(page1.getByLabel(KEY_LABEL[lang])).toHaveValue("");
      await page1.screenshot({ path: `test-results/hardening-other-tab-${lang}.png`, fullPage: true });
    });

    test("localStorage.clear in the other tab does the same", async ({ context }) => {
      const { page1, page2 } = await rememberedKeyOnPage1(context);
      await page2.evaluate(() => localStorage.clear());
      await expect(page1.getByRole("main")).toContainText(MSG[lang]);
      await expect(page1.getByLabel(KEY_LABEL[lang])).toHaveValue("");
    });

    test("another key written in the other tab changes nothing here", async ({ context }) => {
      const { page1, page2 } = await rememberedKeyOnPage1(context);
      await page2.evaluate((s) => localStorage.setItem(s, "sk-ant-other-fake-key-0000"), SLOT);
      await page2.evaluate(() => localStorage.setItem("jd2cv.unrelated", "1"));
      await page1.waitForTimeout(300);
      await expect(page1.getByRole("main")).not.toContainText(MSG[lang]);
    });
  });
}
