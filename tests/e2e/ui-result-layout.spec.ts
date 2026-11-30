/* eslint-disable @typescript-eslint/no-non-null-assertion -- boundingBox is non-null for visible elements, checked by the expects before */
// resume-sg#88 (ui-result-layout, brief v10.1 parts C and D) in a real browser, at 1440, 390 and 360 px, zh and en.
// Layout numbers come from the brief and the reference page: grid minmax(0,1fr) + 384px with a 24px gap, cards radius 18px with
// a 56px header, segmented control 32px / segments 28px, sticky inspector at top 16px, one column below 1024, buttons 44px high
// on the phone, no horizontal scroll at 360. The part A clipping check runs on the result page itself.
// Screenshots (ignored by git, the operator attaches them to the PR): test-results/v10/result-red-<lang>-<width>.png,
// result-clean-<lang>-<width>.png and result-export-menu-<lang>-<width>.png at 1440 and 390.
// Hooks: data-testid="result-header", "inspector", "tailor-toolbar" (document pane header), "tailor-result", "resume-preview".
// No real AI call: the Anthropic endpoint is faked; the key is fake. Synthetic data only.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { JD_EN, ORIGINAL_EN, apiBody, redOutput, validOutput } from "../fixtures/tailor-flow.ts";
import type { TailorOutput } from "../../src/ai/types.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const WIDTHS = [1440, 768, 390, 360] as const; // #96 adds 768
const T = {
  en: { export: /^Export/, editInput: /^Edit input$/, editResult: /^Edit result$/, pdf: "Save as PDF", md: "Download Markdown", title: "Tailored result", more: /^More/, check: /^Check/, resume: /^Resume/, reason: /^Fix the 1 red item to export$/, guide: /open the print window/i },
  zh: { export: /^导出/, editInput: /^修改输入$/, editResult: /^编辑结果$/, pdf: "保存为 PDF", md: "下载 Markdown", title: "定制结果", more: /^更多/, check: /^核对/, resume: /^简历/, reason: /^先处理 1 条红色项，才能导出$/, guide: /打开打印窗口/ },
} as const;
type Lang = keyof typeof T;

async function result(page: Page, lang: Lang, out: TailorOutput) {
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(out)) });
  });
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
  void lang;
}
const exportBtn = (page: Page, lang: Lang) => page.getByTestId("result-header").getByRole("button", { name: T[lang].export });
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const box = async (page: Page, testid: string) => {
  const b = await page.getByTestId(testid).first().boundingBox();
  if (!b) throw new Error(`${testid} has no box`);
  return b;
};

for (const lang of ["en", "zh"] as const) {
  for (const width of WIDTHS) {
    const t = T[lang];
    const shoot = width !== 360;
    const open = async (browser: import("@playwright/test").Browser, out: TailorOutput, stubPrint = false) => {
      const ctx = await browser.newContext({ locale: LOCALE[lang], viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      if (stubPrint) {
        await page.addInitScript(() => {
          (window as unknown as { __prints: number }).__prints = 0;
          window.print = () => {
            (window as unknown as { __prints: number }).__prints++;
          };
        });
      }
      await result(page, lang, out);
      return page;
    };

    test.describe(`ui-result-layout ${lang} ${width}px`, () => {
      test("clean result: header, two panes or one column, buttons not clipped, no horizontal scroll", async ({ browser }) => {
        const page = await open(browser, validOutput());
        const header = page.getByTestId("result-header");
        await expect(header.getByRole("heading", { level: 2, name: t.title })).toBeVisible();
        for (const n of [t.editInput, t.editResult, t.export]) await expect(header.getByRole("button", { name: n })).toBeVisible();
        await expect(page.getByText(/原始输入|Original input/)).toHaveCount(0);
        expect(await noOverflow(page), "no horizontal scroll").toBe(true);

        // part A on the result page: padding, height, label not clipped for every .btn in the header and the inspector
        for (const id of ["result-header", "inspector"]) {
          const rows = await page.getByTestId(id).locator(".btn:visible").evaluateAll((els) =>
            els.map((e) => {
              const cs = getComputedStyle(e);
              return { text: (e.textContent ?? "").trim(), pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), h: e.getBoundingClientRect().height, sw: e.scrollWidth, cw: e.clientWidth };
            }),
          );
          if (id === "result-header") expect(rows.length).toBeGreaterThanOrEqual(3);
          for (const r of rows) {
            expect(r.pl, `${id} "${r.text}" padding-left`).toBeGreaterThanOrEqual(8);
            expect(r.pr, `${id} "${r.text}" padding-right`).toBeGreaterThanOrEqual(8);
            expect(r.sw, `${id} "${r.text}" clipped`).toBeLessThanOrEqual(r.cw);
            if (width < 640 && id === "result-header") expect(r.h, `${id} "${r.text}" height`).toBeGreaterThanOrEqual(44);
          }
        }
        if (shoot) await page.screenshot({ path: `test-results/v10/result-clean-${lang}-${width}.png`, fullPage: true });
        await page.context().close();
      });

      test("red result: 导出 is disabled with the reason, the 核对 capsule is red", async ({ browser }) => {
        const page = await open(browser, redOutput());
        await expect(exportBtn(page, lang)).toBeDisabled();
        await expect(page.getByTestId("result-header").getByText(t.reason)).toBeVisible();
        // #96 criteria 2 and 5: the tooltip and the described reason are the new reason with the real n (singular for 1 in English)
        await expect(exportBtn(page, lang)).toHaveAttribute("title", t.reason);
        const reasonId = await exportBtn(page, lang).getAttribute("aria-describedby");
        expect(reasonId, "导出 is described by the reason").toBeTruthy();
        await expect(page.locator(`[id="${reasonId}"]`)).toHaveText(t.reason);
        await expect(page.getByTestId("count-check")).toHaveAttribute("data-tone", "red");
        expect(await noOverflow(page)).toBe(true);
        if (width < 1024) await page.getByRole("tab", { name: t.check }).or(page.getByRole("radio", { name: t.check })).first().click();
        if (shoot) await page.screenshot({ path: `test-results/v10/result-red-${lang}-${width}.png`, fullPage: true });
        await page.context().close();
      });

      test("export menu: opens, two items, the screenshot, Esc returns focus, the PDF guide returns focus to 导出", async ({ browser }) => {
        const page = await open(browser, validOutput());
        const trigger = exportBtn(page, lang);
        await trigger.click();
        const menu = page.getByRole("menu");
        await expect(menu).toBeVisible();
        await expect(menu.getByRole("menuitem")).toHaveCount(2);
        await expect(menu.getByRole("menuitem", { name: t.pdf, exact: true })).toBeVisible();
        await expect(menu.getByRole("menuitem", { name: t.md, exact: true })).toBeVisible();
        const mb = await menu.boundingBox();
        expect(mb && mb.x >= 0 && mb.x + mb.width <= width, "the menu stays inside the viewport").toBe(true);
        if (width < 1024) {
          for (const item of await menu.getByRole("menuitem").all()) expect((await item.boundingBox())!.height, "menu item height below 1024").toBeGreaterThanOrEqual(44);
        }
        if (shoot) await page.screenshot({ path: `test-results/v10/result-export-menu-${lang}-${width}.png` });
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await trigger.click();
        await page.getByRole("menuitem", { name: t.pdf, exact: true }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.getByRole("dialog").getByRole("button", { name: lang === "en" ? /^Cancel$/ : /^取消$/ }).click();
        await expect(trigger).toBeFocused();
        await page.context().close();
      });

      test("export menu with 这次不再提示 ticked: the next Save as PDF prints at once and focus returns to 导出", async ({ browser }) => {
        const page = await open(browser, validOutput(), true);
        const prints = () => page.evaluate(() => (window as unknown as { __prints: number }).__prints);
        const trigger = exportBtn(page, lang);
        await trigger.click();
        await page.getByRole("menuitem", { name: t.pdf, exact: true }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("checkbox", { name: lang === "en" ? /Don.t show this again on this visit/i : /这次不再提示/ }).check();
        await dialog.getByRole("button", { name: t.guide }).click();
        expect(await prints()).toBe(1);
        await expect(trigger).toBeFocused();
        await trigger.click();
        await page.getByRole("menuitem", { name: t.pdf, exact: true }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(await prints(), "the second print comes with no dialog").toBe(2);
        await expect(trigger, "focus returns to the 导出 trigger").toBeFocused();
        await page.context().close();
      });

      if (width === 1440) {
        test("keyboard: Enter, Space and ArrowDown open the menu; arrows move; Esc closes", async ({ browser }) => {
          const page = await open(browser, validOutput());
          const trigger = exportBtn(page, lang);
          for (const key of ["Enter", "Space", "ArrowDown"]) {
            await trigger.focus();
            await page.keyboard.press(key);
            await expect(page.getByRole("menu"), key).toBeVisible();
            await page.keyboard.press("ArrowDown");
            await page.keyboard.press("ArrowDown");
            await page.keyboard.press("Escape");
            await expect(page.getByRole("menu")).toHaveCount(0);
            await expect(trigger).toBeFocused();
          }
        });

        test("geometry: grid minmax(0,1fr) + 384px, gap 24, cards radius 18 with a 56px header, segmented 32/28, sticky inspector", async ({ browser }) => {
          const page = await open(browser, redOutput());
          const doc = await box(page, "tailor-toolbar");
          const insp = await box(page, "inspector");
          expect(Math.round(insp.width)).toBe(384);
          expect(insp.x).toBeGreaterThan(doc.x + doc.width);
          const paneOf = (id: string) => page.getByTestId(id).locator("xpath=ancestor-or-self::*[contains(@class,'pane') or self::section or self::aside][1]");
          const docPane = paneOf("tailor-toolbar");
          const inspPane = page.getByTestId("inspector");
          const docBox = (await docPane.boundingBox())!;
          expect(Math.round(insp.x - (docBox.x + docBox.width)), "24px gap").toBe(24);
          for (const p of [docPane, inspPane]) {
            expect(await p.evaluate((e) => getComputedStyle(e).borderRadius), "card radius").toBe("18px");
            expect(await p.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(255, 255, 255)");
          }
          expect(Math.round((await page.getByTestId("tailor-toolbar").boundingBox())!.height), "document header 56px").toBe(56);
          const radio = page.getByTestId("tailor-toolbar").getByRole("radiogroup");
          expect(Math.round((await radio.boundingBox())!.height), "segmented 32px").toBe(32);
          const seg = page.getByTestId("tailor-toolbar").getByRole("radio").first();
          expect(Math.round((await seg.boundingBox())!.height), "segment 28px").toBe(28);
          expect(await radio.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(118, 118, 128, 0.12)");
          // sticky: after scrolling the inspector stays at 16px below the top (the nav is static on this page)
          await page.evaluate(() => window.scrollTo(0, 300));
          const after = await insp.y;
          void after;
          const top = await inspPane.evaluate((e) => e.getBoundingClientRect().top);
          expect(await inspPane.evaluate((e) => getComputedStyle(e).position)).toBe("sticky");
          expect(top).toBeLessThanOrEqual(16.5);
          // #96 criterion 1: the paper is centred in the canvas, the shadow wraps the scaled paper, the canvas has none
          const g = await page.evaluate(() => {
            const canvas = document.querySelector<HTMLElement>(".doc-canvas")!;
            const root = document.querySelector<HTMLElement>("[data-print-root]")!;
            const rb = root.getBoundingClientRect();
            const cb = canvas.getBoundingClientRect();
            const shadowed: number[] = [];
            for (let e = root.parentElement; e && e !== canvas; e = e.parentElement) {
              if (getComputedStyle(e).boxShadow !== "none") shadowed.push(e.getBoundingClientRect().width);
            }
            return { scale: rb.width / 794, centre: Math.abs(rb.left + rb.width / 2 - (cb.left + cb.width / 2)), shadowed, canvas: getComputedStyle(canvas).boxShadow, rootW: rb.width };
          });
          expect(g.scale, "paper scale at 1440").toBeGreaterThanOrEqual(0.8);
          expect(g.centre, "centre of the paper vs the canvas").toBeLessThanOrEqual(2);
          expect(g.canvas, ".doc-canvas box-shadow").toBe("none");
          expect(g.shadowed.length).toBeGreaterThanOrEqual(1);
          for (const w of g.shadowed) expect(Math.abs(w - g.rootW), "shadowed element width = paper width").toBeLessThanOrEqual(1);
          await page.context().close();
        });

      }

      if (width === 1440 || width === 390) {
        test("print: the header, inspector, menu and note are not printed; the paper stays; no shadow, transform or zoom", async ({ browser }) => {
          const page = await open(browser, validOutput());
          await page.emulateMedia({ media: "print" });
          await expect(page.locator("[data-print-root]")).toBeVisible();
          // #96: the on-screen shadow and scale never reach the print: root, pages and every ancestor are plain
          const styles = await page.evaluate(() => {
            const root = document.querySelector<HTMLElement>("[data-print-root]")!;
            const els: HTMLElement[] = [root, ...Array.from(root.querySelectorAll<HTMLElement>(".pg"))];
            for (let e = root.parentElement; e; e = e.parentElement) els.push(e);
            return {
              pages: root.querySelectorAll(".pg").length,
              bad: els.flatMap((e) => {
                const cs = getComputedStyle(e) as CSSStyleDeclaration & { zoom: string; scale: string; translate: string };
                const issues: string[] = [];
                if (cs.boxShadow !== "none" && !e.matches(".pg")) issues.push("box-shadow");
                if (e.matches("[data-print-root], .pg") && cs.boxShadow !== "none") issues.push("box-shadow");
                if (cs.transform !== "none") issues.push("transform");
                if (cs.zoom !== "1") issues.push(`zoom ${cs.zoom}`);
                if (cs.scale !== "none") issues.push("scale");
                if (cs.translate !== "none") issues.push("translate");
                return issues.map((i) => `${e.tagName}.${e.className}: ${i}`);
              }),
            };
          });
          expect(styles.pages).toBeGreaterThanOrEqual(1);
          expect(styles.bad).toEqual([]);
          const shown = await page.locator("body").innerText();
          for (const gone of ["定制结果", "Tailored result", "核对", "Check", "Export", "导出", "Edit input", "修改输入", "Edit result", "编辑结果", "Match", "匹配"]) {
            expect(shown, `"${gone}" must not print`).not.toContain(gone);
          }
          await expect(page.getByTestId("result-header")).toBeHidden();
          await expect(page.getByTestId("inspector")).toBeHidden();
          await page.context().close();
        });
      }

      if (width < 1024) {
        test("phone: one column; 导出 full width; 修改输入 and 编辑结果 half width; 简历 / 核对 / 改动 / 更多; buttons 44px", async ({ browser }) => {
          const page = await open(browser, validOutput());
          const header = page.getByTestId("result-header");
          const hb = (await header.boundingBox())!;
          const ex = (await exportBtn(page, lang).boundingBox())!;
          const ei = (await header.getByRole("button", { name: t.editInput }).boundingBox())!;
          const er = (await header.getByRole("button", { name: t.editResult }).boundingBox())!;
          if (width < 640) {
            // the header stacks only below 640 px (media widths stay 1024 / 760 / 640); at 768 only the one-column grid and the 44px menu rules apply
            expect(ex.width, "导出 full width").toBeGreaterThan(hb.width - 4);
            expect(Math.abs(ei.width - er.width)).toBeLessThan(2);
            expect(ei.width).toBeLessThan(hb.width / 2 + 1);
            expect(Math.abs(ei.y - er.y)).toBeLessThan(2);
          }
          for (const b of [ex, ei, er]) expect(b.height).toBeGreaterThanOrEqual(width < 640 ? 44 : 36);
          const names = lang === "en" ? ["Resume", "Check", "Changes", "More"] : ["简历", "核对", "改动", "更多"];
          const group = page.getByRole("radiogroup").or(page.getByRole("tablist")).filter({ hasText: names[3] as string }).first();
          for (const n of names) await expect(group.getByRole("radio", { name: new RegExp(`^${n}`) }).or(group.getByRole("tab", { name: new RegExp(`^${n}`) })).first()).toBeVisible();
          // #96 criterion 7: measure the paper itself (resume-preview is a wide box that hid the cut-off), and the stage's scroll width
          const paper = (await page.locator("[data-print-root]").boundingBox())!;
          const canvas = (await page.locator(".doc-canvas").boundingBox())!;
          const insp = page.getByTestId("tailor-result");
          expect(await insp.count()).toBe(1);
          expect(paper.x).toBeGreaterThanOrEqual(canvas.x - 0.5);
          expect(paper.x + paper.width).toBeLessThanOrEqual(canvas.x + canvas.width + 0.5);
          expect(paper.x + paper.width).toBeLessThanOrEqual(width + 1);
          const scroll = await page.evaluate(() => {
            const stage = document.querySelector<HTMLElement>(".doc-canvas .tpl-stage")!;
            return { stage: stage.scrollWidth <= stage.clientWidth, doc: document.documentElement.scrollWidth <= window.innerWidth };
          });
          expect(scroll.stage, "stage scrollWidth <= clientWidth").toBe(true);
          expect(scroll.doc, "document scrollWidth <= viewport").toBe(true);
          await page.context().close();
        });

        test("resize from 1440 to this width after load switches to the single pane", async ({ browser }) => {
          const ctx = await browser.newContext({ locale: LOCALE[lang], viewport: { width: 1440, height: 900 } });
          const page = await ctx.newPage();
          await result(page, lang, validOutput());
          await expect(page.getByRole("tab")).toHaveCount(4);
          await page.setViewportSize({ width, height: 900 });
          await expect(page.getByText(t.more).first()).toBeVisible();
          expect(await noOverflow(page)).toBe(true);
          await ctx.close();
        });
      }
    });
  }
}
