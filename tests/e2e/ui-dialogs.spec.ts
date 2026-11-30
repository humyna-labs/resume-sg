// resume-sg#87 (ui-dialogs, brief v10.1 parts A and B) end to end. Every dialog (PDF guide, Clear all, the key question, replace
// with sample, the editor's Clear, Delete all my data, the Generate cancel, the match-analysis cancel, the template preview)
// is opened at 1440, 390 and 360 px in zh and en; each is checked for button size and clipping (A5) and, at 1440 and 390,
// saved as test-results/v10/dialog-<name>-<lang>-<width>.png (ignored by git; the operator attaches them to the PR).
// A1: at 390 the result page action buttons and a dialog footer button are at least 44 px high.
// No real AI call: the Anthropic endpoint is faked; the key is a fake remembered key.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { JD_EN, ORIGINAL_EN, apiBody, emptyOutput, validOutput } from "../fixtures/tailor-flow.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const WIDTHS = [1440, 390, 360] as const;
// validOutput() is a faithful output for ORIGINAL_EN, so the result page has no red items and Save as PDF stays enabled.
const RESUME = ORIGINAL_EN;
const JD = JD_EN;

const T = {
  en: {
    generate: /^Generate tailored resume$/, cancel: /^Cancel$/, keepWaiting: /^Keep waiting$/, pdf: /^Save as PDF/i, exportBtn: /^Export/, more: /^More/, editInput: /^Edit input$/,
    editResult: /^Edit result$/, del: /^Delete all my data$/, clearAll: /^Clear all$/, edClear: /^Clear$/, example: /try an example/i, backend: /backend engineer/i,
    preview: /^Preview/, matchTab: /^Match/, matchGen: /^Generate match analysis$/, cancelGen: /^Cancel$/,
  },
  zh: {
    generate: /^生成定制简历$/, cancel: /^取消$/, keepWaiting: /^继续等待$/, pdf: /^保存为 ?PDF/i, exportBtn: /^导出/, more: /^更多/, editInput: /^修改输入$/,
    editResult: /^编辑结果$/, del: /^删除我的所有数据$/, clearAll: /^清除全部$/, edClear: /^清空$/, example: /用示例试试/, backend: /后端工程师/,
    preview: /^预览/, matchTab: /^匹配/, matchGen: /^生成匹配分析$/, cancelGen: /^取消生成$/,
  },
} as const;

type Lang = keyof typeof T;
const dialogOf = (page: Page) => page.getByRole("alertdialog").or(page.getByRole("dialog")).first();

/** A1/A5: every visible .btn inside `root` has padding-inline >= 14, height >= 32 (>= 44 below 640) and a label that is not clipped. */
async function expectButtons(root: Locator, name: string, width: number) {
  const rows = await root.locator(".btn").evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === "fixed")
      .map((e) => {
        const cs = getComputedStyle(e);
        return { text: (e.textContent ?? "").trim(), pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), h: e.getBoundingClientRect().height, sw: e.scrollWidth, cw: e.clientWidth };
      }),
  );
  expect(rows.length, `${name}: the dialog has .btn buttons`).toBeGreaterThan(1);
  for (const r of rows) {
    expect(r.pl, `${name} "${r.text}" padding-left`).toBeGreaterThanOrEqual(14);
    expect(r.pr, `${name} "${r.text}" padding-right`).toBeGreaterThanOrEqual(14);
    expect(r.h, `${name} "${r.text}" height`).toBeGreaterThanOrEqual(width < 640 ? 44 : 32);
    expect(r.sw, `${name} "${r.text}" clipped`).toBeLessThanOrEqual(r.cw);
  }
}

/** Fake API: call 1 hangs (for the Generate cancel), call 2 answers (the result), every later call hangs (the match cancel). */
async function fakeApi(page: Page, output: object) {
  let n = 0;
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    n++;
    if (n === 2) return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(output)) });
    return undefined; // left pending until the app aborts it
  });
}
async function fakeApiPlain(page: Page, output: object) {
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(output)) });
  });
}

async function toStep4(page: Page, lang: Lang) {
  await page.goto("/#/app");
  await page.evaluate((k) => localStorage.setItem("jd2cv.apiKey", k), KEY); // a remembered key: the key question exists
  await page.reload();
  await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(RESUME);
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^(Job description|职位描述)/).fill(JD);
  await page.getByTestId("step-next").click();
  void lang;
}

test.describe("ui-dialogs: every dialog, sizes, clipping and screenshots", () => {
  for (const lang of ["en", "zh"] as const) {
    for (const width of WIDTHS) {
      test(`every dialog, ${lang}, ${width}px`, async ({ browser }) => {
        const ctx = await browser.newContext({ locale: LOCALE[lang], viewport: { width, height: 900 } });
        const page = await ctx.newPage();
        const t = T[lang];
        const shot = (name: string) => (width === 360 ? Promise.resolve(undefined) : page.screenshot({ path: `test-results/v10/dialog-${name}-${lang}-${width}.png` }));
        const check = async (name: string, closeWith?: () => Promise<void>) => {
          const d = dialogOf(page);
          await expect(d, name).toBeVisible();
          await expectButtons(d, name, width);
          await shot(name);
          if (closeWith) await closeWith();
        };
        const esc = () => page.keyboard.press("Escape");
        await fakeApi(page, validOutput());

        // replace with sample (step 1, text in the box)
        await page.goto("/#/app");
        await page.evaluate((k) => localStorage.setItem("jd2cv.apiKey", k), KEY);
        await page.reload();
        await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(RESUME);
        await page.getByRole("main").getByRole("button", { name: t.example }).or(page.getByRole("main").getByRole("combobox", { name: t.example })).first().click();
        await page.getByRole("menuitem", { name: t.backend }).or(page.getByRole("option", { name: t.backend })).or(page.getByRole("button", { name: t.backend })).first().click();
        await check("replace-sample", esc);

        // template preview (step 3)
        await page.getByTestId("step-next").click();
        await page.getByLabel(/^(Job description|职位描述)/).fill(JD);
        await page.getByTestId("step-next").click();
        await page.getByRole("button", { name: t.preview }).first().click();
        await check("template-preview", esc);
        await page.getByTestId("step-next").click();

        // Generate cancel (the first request hangs)
        await page.getByRole("button", { name: t.generate }).click();
        await expect(page.getByTestId("tailor-progress")).toBeVisible();
        await page.getByRole("main").getByRole("button", { name: t.cancelGen }).click();
        await check("generate-cancel");
        await page.getByTestId("cancel-confirm").click();
        await expect(page.getByTestId("tailor-progress")).toHaveCount(0);

        // result (the second request answers)
        await page.getByRole("button", { name: t.generate }).click();
        await expect(page.getByTestId("tailor-result")).toBeVisible();

        // match-analysis cancel (the third request hangs)
        // #88: below 1024 px 匹配 sits behind 更多 of the phone control
        if (width < 1024) await page.getByRole("tab", { name: t.more }).or(page.getByRole("radio", { name: t.more })).first().click();
        await page.getByRole("tab", { name: t.matchTab }).or(page.getByRole("radio", { name: t.matchTab })).or(page.getByRole("button", { name: t.matchTab })).first().click();
        await page.getByRole("tabpanel").getByRole("button", { name: t.matchGen }).click();
        await page.getByRole("main").getByRole("button", { name: t.cancelGen }).click();
        await check("match-cancel");
        await page.getByTestId("cancel-confirm").click();
        await expect(page.getByTestId("tailor-progress")).toHaveCount(0);

        // PDF guide
        await page.getByTestId("result-header").getByRole("button", { name: t.exportBtn }).click();
        await page.getByRole("menuitem", { name: t.pdf }).click();
        await check("pdf-guide", esc);

        // Delete all my data
        await page.getByRole("main").getByRole("button", { name: t.del }).click();
        await check("delete-all", () => page.getByTestId("delete-all-cancel").click());

        // the editor's own Clear
        await page.getByRole("main").getByRole("button", { name: t.editResult }).click();
        await expect(page.getByTestId("resume-editor")).toBeVisible();
        await page.getByTestId("resume-editor").getByRole("button", { name: t.edClear }).click();
        await check("editor-clear", esc);

        // Clear all, then the key question
        await page.getByTestId("autosave-note").getByRole("button", { name: t.clearAll }).click();
        await check("clear-all", () => dialogOf(page).getByRole("button", { name: lang === "en" ? /^Clear$/ : /^清除$/ }).click());
        await check("clear-key");
        await ctx.close();
      });
    }
  }

  for (const lang of ["en", "zh"] as const) {
    test(`A1: at 390 px the result page action buttons and a dialog footer button are 44 px or more, ${lang}`, async ({ browser }) => {
      const ctx = await browser.newContext({ locale: LOCALE[lang], viewport: { width: 390, height: 900 } });
      const page = await ctx.newPage();
      const t = T[lang];
      await fakeApiPlain(page, emptyOutput());
      await toStep4(page, lang);
      await page.getByTestId("step-next").click();
      await page.getByRole("button", { name: t.generate }).click();
      await expect(page.getByTestId("tailor-result")).toBeVisible();
      for (const [name, re] of [["edit input", t.editInput], ["edit result", t.editResult], ["export", t.exportBtn]] as const) {
        const box = await page.getByTestId("result-header").getByRole("button", { name: re }).first().boundingBox();
        expect(box?.height ?? 0, `${name} height at 390 px`).toBeGreaterThanOrEqual(44);
      }
      await page.getByTestId("result-header").getByRole("button", { name: t.exportBtn }).click();
      await page.getByRole("menuitem", { name: t.pdf }).click();
      const foot = dialogOf(page).getByRole("button");
      const n = await foot.count();
      for (const i of [n - 2, n - 1]) expect((await foot.nth(i).boundingBox())?.height ?? 0, `dialog footer button ${i}`).toBeGreaterThanOrEqual(44);
      await ctx.close();
    });
  }
});
