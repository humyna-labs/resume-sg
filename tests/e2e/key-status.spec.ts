// resume-sg#101: the step 4 key row, with a mocked Anthropic API. Screenshots of states A-D of v12-keyrow.png go to
// test-results/v12/keyrow-<a|b|c|d>-<lang>-<width>.png (zh and en, 1440 and 390 wide).
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { walkToStep4 } from "./flow-helpers.ts";
import { sseBody } from "../fixtures/sse.ts";

const API = "https://api.anthropic.com/v1/messages";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "POST, OPTIONS",
};
const OWNER_KEY = "owner-typed-invalid-key-111";
const GOOD_KEY = "sk-ant-fakekey-abcd3f9a";
const CHANGED_KEY = "sk-ant-fakekey-abcd3f9b";
const T = {
  en: { try: "Try this example", keep: "Keep my text", untested: "Not tested yet", ok: "Works", test: "Test connection", change: "Change", label: "Anthropic API key", bad: "The key is not valid.", hint: "Anthropic keys usually start with sk-ant-" },
  zh: { try: "用这个例子试一试", keep: "保留我的内容", untested: "还没测试", ok: "可以使用", test: "测试连接", change: "修改", label: "Anthropic API key（密钥）", bad: "key 无效", hint: "sk-ant-" },
} as const;
const SIZES = [
  { w: 1440, h: 900 },
  { w: 390, h: 844 },
];

async function mock(page: Page, status: number, hits: string[] = []) {
  await page.route(API, (route) => {
    hits.push(route.request().method());
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (status !== 200) return route.fulfill({ status, headers: CORS, contentType: "application/json", body: "{}" });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: sseBody({ text: "ok", stopReason: "max_tokens", outputTokens: 1 }) });
  });
}
const shot = (page: Page, state: string, lang: string, w: number) =>
  page.screenshot({ path: `test-results/v12/keyrow-${state}-${lang}-${w}.png`, fullPage: true });

for (const lang of ["en", "zh"] as const) {
  const c = T[lang];
  test.describe(`key status ${lang}`, () => {
    test.use({ locale: lang === "zh" ? "zh-CN" : "en-US" });
    const row = (page: Page) => page.getByTestId("key-row");
    const btn = (page: Page, name: string) => row(page).getByRole("button", { name, exact: true });

    for (const { w, h } of SIZES) {
      test(`1. the owner's repro with a key ending in 111 (${w}): full panel and format hint, never Connected or Works (D)`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await mock(page, 200);
        await page.goto("/#/app");
        await walkToStep4(page, "Sam Sample", "Any job", OWNER_KEY);
        // the owner's trigger: in-app route change to the example page, "Try this example", then "Keep my text"
        // autosave is debounced to one second: wait until the typed text is in the saved session before leaving the page
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem("jd2cv.session") ?? ""), { timeout: 4000 }).toContain("Sam Sample");
        await page.evaluate(() => { window.location.hash = "#/example"; });
        const tryLink = page.getByRole("link", { name: c.try, exact: true }).locator("visible=true").first(); // the sticky bar (1440) or the bottom bar (390)
        await expect(tryLink).toBeVisible();
        await tryLink.click();
        const dialog = page.getByRole("alertdialog");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: c.keep, exact: true }).click();
        await expect(dialog).toHaveCount(0);
        // the saved session reopens on the step the user left; go forward until step 4 (the key row) shows again
        const keyField = row(page).getByLabel(c.label, { exact: true });
        const next = page.getByTestId("step-next");
        for (let i = 0; i < 4 && !(await keyField.isVisible()); i++) await next.click();
        await expect(row(page).getByLabel(c.label, { exact: true })).toBeVisible();
        await expect(row(page)).toContainText(c.hint);
        await expect(row(page)).not.toContainText(/Connected|已连接/);
        await expect(row(page)).not.toContainText(c.ok);
        await expect(row(page)).not.toContainText(c.untested);
        await shot(page, "d", lang, w);
      });

      test(`2. a sk-ant- key answered with 401 (${w}): full panel and "key is not valid" (C)`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await mock(page, 401);
        await page.goto("/#/app");
        await walkToStep4(page, "Sam Sample", "Any job", GOOD_KEY);
        await page.getByTestId("step-footer").getByRole("button", { name: /^(← Back|← 上一步)$/ }).click();
        await page.getByTestId("step-next").click();
        await expect(btn(page, c.test)).toBeVisible(); // compact row, A
        await shot(page, "a", lang, w);
        await btn(page, c.test).click();
        await expect(row(page).getByLabel(c.label, { exact: true })).toBeVisible();
        await expect(row(page)).toContainText(c.bad);
        await expect(row(page)).not.toContainText(c.ok);
        await expect(row(page)).not.toContainText(/Connected|已连接/);
        await expect(page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ })).toBeDisabled();
        await shot(page, "c", lang, w);
      });

      test(`3. the same key after a successful Test connection (${w}): Works; one character changed: Not tested yet (B)`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        const hits: string[] = [];
        await mock(page, 200, hits);
        await page.goto("/#/app");
        await walkToStep4(page, "Sam Sample", "Any job", GOOD_KEY);
        await page.getByTestId("step-footer").getByRole("button", { name: /^(← Back|← 上一步)$/ }).click();
        await page.getByTestId("step-next").click();
        await expect(row(page)).toContainText(c.untested);
        expect(hits.filter((m) => m === "POST")).toHaveLength(0); // nothing is sent by itself
        await btn(page, c.test).click();
        await expect(row(page)).toContainText(c.ok);
        await expect(btn(page, c.test)).toHaveCount(0);
        await expect(btn(page, c.change)).toBeVisible();
        expect(hits.filter((m) => m === "POST")).toHaveLength(1);
        await shot(page, "b", lang, w);
        await btn(page, c.change).click();
        await row(page).getByLabel(c.label, { exact: true }).fill(CHANGED_KEY);
        await page.getByTestId("step-footer").getByRole("button", { name: /^(← Back|← 上一步)$/ }).click();
        await page.getByTestId("step-next").click();
        await expect(row(page)).toContainText(c.untested);
        await expect(row(page)).not.toContainText(c.ok);
        await expect(btn(page, c.test)).toBeVisible();
      });
    }
  });
}
