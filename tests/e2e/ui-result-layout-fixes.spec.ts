/* eslint-disable @typescript-eslint/no-non-null-assertion -- boundingBox and the queried elements exist, checked by the expects before */
// resume-sg#96 (ui-result-layout-fixes) in a real browser: criterion 1 (the paper scales to the canvas, is centred, the shadow is
// on the element wrapping the paper), criterion 7 (below 1024 the whole paper is visible, no horizontal scroll, at 360, 390 and
// 768) and criterion 9 (the result page is at most 1200 px wide with 32 px side padding; steps 1-4 keep their width).
// Hooks: `.doc-canvas` (inside the document pane), `[data-print-root]` (the paper), `.tpl-stage` (the stage inside the canvas).
// Screenshots (ignored by git, the operator attaches them to the PR): test-results/v10/result-fixes-<lang>-<width>.png.
// No real AI call: the Anthropic endpoint is faked; the key is fake. Synthetic data only.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { JD_EN, ORIGINAL_EN, apiBody, redOutput, validOutput } from "../fixtures/tailor-flow.ts";
import type { TailorOutput } from "../../src/ai/types.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const PAPER = 794;

async function result(page: Page, out: TailorOutput) {
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(out)) });
  });
  await page.goto("about:blank"); // a second call on one page must reload: the same hash would keep step 5
  await page.goto("/#/app");
  await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(ORIGINAL_EN);
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^(Job description|职位描述)/).fill(JD_EN);
  await page.getByTestId("step-next").click();
  await page.getByRole("radio", { name: /^english$/i }).first().click();
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^Anthropic API key/).fill(KEY);
  await page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ }).click();
  await expect(page.getByTestId("tailor-result")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".doc-canvas [data-print-root]")).toBeVisible();
}

/** The geometry of the paper inside the canvas, and every shadow between the paper and the canvas. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLElement>(".doc-canvas")!;
    const root = document.querySelector<HTMLElement>("[data-print-root]")!;
    const stage = canvas.querySelector<HTMLElement>(".tpl-stage")!;
    const rb = root.getBoundingClientRect();
    const cb = canvas.getBoundingClientRect();
    const shadowed: { tag: string; width: number }[] = [];
    for (let e = root.parentElement; e && e !== canvas; e = e.parentElement) {
      if (getComputedStyle(e).boxShadow !== "none") shadowed.push({ tag: `${e.tagName}.${e.className}`, width: e.getBoundingClientRect().width });
    }
    return {
      rootLeft: rb.left, rootRight: rb.right, rootWidth: rb.width, rootCentre: rb.left + rb.width / 2,
      canvasLeft: cb.left, canvasRight: cb.right, canvasCentre: cb.left + cb.width / 2,
      canvasShadow: getComputedStyle(canvas).boxShadow, stageShadow: getComputedStyle(stage).boxShadow, rootShadow: getComputedStyle(root).boxShadow,
      shadowed,
      stageScroll: stage.scrollWidth, stageClient: stage.clientWidth,
      docScroll: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      canvasScroll: canvas.scrollWidth, canvasClient: canvas.clientWidth,
    };
  });

for (const lang of ["en", "zh"] as const) {
  for (const width of [1440, 768, 390, 360] as const) {
    test.describe(`ui-result-layout-fixes ${lang} ${width}px`, () => {
      test.use({ viewport: { width, height: 900 }, locale: LOCALE[lang] });

      test(`the paper fits the canvas${width < 1024 ? ", nothing is cut off, no horizontal scroll" : ", is centred and the shadow is on the scaled paper only"}`, async ({ page }) => {
        await result(page, validOutput());
        const m = await measure(page);
        const scale = m.rootWidth / PAPER;
        expect(scale, "the paper is scaled down, never up").toBeLessThanOrEqual(1.005);
        expect(scale, "the paper is not collapsed").toBeGreaterThan(0.3);
        expect(m.rootLeft, "paper left >= canvas left").toBeGreaterThanOrEqual(m.canvasLeft - 0.5);
        expect(m.rootRight, "paper right <= canvas right").toBeLessThanOrEqual(m.canvasRight + 0.5);
        expect(m.rootRight, "paper right <= viewport").toBeLessThanOrEqual(width + 1);
        expect(Math.abs(m.rootCentre - m.canvasCentre), "paper centre vs canvas centre").toBeLessThanOrEqual(2);
        expect(m.stageScroll, "the stage does not scroll sideways").toBeLessThanOrEqual(m.stageClient);
        expect(m.canvasScroll, "the canvas does not scroll sideways").toBeLessThanOrEqual(m.canvasClient);
        expect(m.docScroll, "the page does not scroll sideways").toBeLessThanOrEqual(m.innerWidth);
        expect(m.canvasShadow, "the canvas carries no shadow").toBe("none");
        expect(m.stageShadow, "the stage carries no shadow").toBe("none");
        expect(m.rootShadow, "the print root itself carries no shadow").toBe("none");
        expect(m.shadowed.length, "one element wrapping the paper carries the shadow").toBeGreaterThanOrEqual(1);
        for (const s of m.shadowed) expect(Math.abs(s.width - m.rootWidth), `${s.tag} width ${s.width} vs paper ${m.rootWidth}`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: `test-results/v10/result-fixes-${lang}-${width}.png`, fullPage: true });
      });

      if (width === 1440) {
        // One wizard walk per test: each test gets a fresh browser context, so no walk meets a restored session (owner, third message).
        for (const [name, make] of [["a red result", redOutput], ["a clean result", validOutput]] as const) {
          test(`owner: the paper scale is at least 0.8 with ${name}`, async ({ page }) => {
            await result(page, make());
            const m = await measure(page);
            expect(m.rootWidth / PAPER, "paper scale at 1440").toBeGreaterThanOrEqual(0.8);
            expect(Math.abs(m.rootCentre - m.canvasCentre)).toBeLessThanOrEqual(2);
            expect(m.canvasShadow).toBe("none");
            expect(m.shadowed.length).toBeGreaterThanOrEqual(1);
            for (const s of m.shadowed) expect(Math.abs(s.width - m.rootWidth)).toBeLessThanOrEqual(1);
          });
        }

        test("owner: the result page is at most 1200 px wide with 32 px side padding; steps 1-4 keep today's width", async ({ page }) => {
          await page.goto("/#/app");
          await expect(page.getByTestId("step-heading")).toBeVisible();
          const step1 = await page.evaluate(() => {
            const wrap = document.querySelector<HTMLElement>("[data-testid=step-heading]")!.closest<HTMLElement>(".wrap")!;
            const card = document.querySelector<HTMLElement>(".wz-card")!;
            const cs = getComputedStyle(wrap);
            return { wrap: wrap.getBoundingClientRect().width, pad: cs.paddingLeft, max: cs.maxWidth, card: card.getBoundingClientRect().width };
          });
          expect(step1.wrap, "steps 1-4: the page wrap keeps its full width").toBe(1440);
          expect(step1.pad).toBe("24px");
          expect(step1.max).toBe("none");
          expect(step1.card).toBe(860);

          await result(page, validOutput());
          const r = await page.evaluate(() => {
            const wrap = document.querySelector<HTMLElement>("[data-testid=tailor-result]")!.closest<HTMLElement>(".wrap")!;
            const cs = getComputedStyle(wrap);
            const grid = document.querySelector<HTMLElement>("[data-testid=tailor-result]")!.getBoundingClientRect();
            const head = document.querySelector<HTMLElement>("[data-testid=result-header]")!.getBoundingClientRect();
            return { wrap: wrap.getBoundingClientRect().width, max: cs.maxWidth, pl: cs.paddingLeft, pr: cs.paddingRight, box: cs.boxSizing, grid: grid.width, gridX: grid.x, head: head.width };
          });
          expect(r.max).toBe("1200px");
          expect(r.pl).toBe("32px");
          expect(r.pr).toBe("32px");
          expect(r.box).toBe("border-box");
          expect(r.wrap).toBeLessThanOrEqual(1200);
          expect(r.grid, "the grid fills the 1136 px content box").toBeGreaterThanOrEqual(1120);
          expect(r.grid).toBeLessThanOrEqual(1136.5);
          expect(r.head).toBeLessThanOrEqual(1136.5);
          expect(r.gridX, "the 1200 px wrap is centred in 1440").toBeGreaterThanOrEqual(150);
          expect(r.gridX).toBeLessThanOrEqual(160);
        });

        test("the page count shown matches the rendered pages while the paper is scaled", async ({ page }) => {
          await result(page, validOutput());
          const n = await page.locator("[data-print-root] [data-page]").count();
          await expect(page.getByTestId("page-count")).toContainText(n === 1 ? /1 (page|页)/ : new RegExp(`${n} (pages|页)`));
        });
      }
    });
  }
}
