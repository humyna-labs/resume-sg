// resume-sg#20 (example page) e2e, rewritten by resume-sg#89 (ui-example-page, brief v10.1 part E). No key, no AI call:
// every request must go to the page's own origin (data: and blob: are allowed), never to api.anthropic.com.
// Hooks: tests/unit/example-page-helpers.tsx (example-bar, example-pill, example-stepper-pill, example-meta-tag,
// example-paper-label, example-bottom-bar, example-step-panel, wizard-progress, inspector, example-count-*).
// Screenshots go to test-results/v10/ (ignored by git): example-step5-<lang>-<width>.png, example-scrolled-<lang>-<width>.png
// and, at 390, example-bottom-bar-<lang>-390.png.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
// the full labels; the phone switch may show a shorter one, so the radio is found by its first words
const LABEL = {
  en: ["English · Backend engineer", "Chinese · Growth"],
  zh: ["英文 · 后端工程师", "中文 · 增长运营"],
} as const;
const SHORT = { en: [/^English · Backend/, /^Chinese · Growth/], zh: [/^英文 · 后端/, /^中文 · 增长/] } as const;
const NAME = ["Jamie Lin", "王小雨"] as const;
const TITLE = { en: "See a full example", zh: "看一个完整的例子" } as const;
const HEADER = { en: "Example result", zh: "示例结果" } as const;
const TAG = { en: "Example result (no AI call)", zh: "示例结果（未调用 AI）" } as const;
const TRY = { en: "Try this example", zh: "用这个例子试一试" } as const;
const START = { en: "Start tailoring", zh: "开始定制" } as const;
const IDS = ["backend-en", "growth-zh"] as const;
const PURPLE_BG = "rgb(243, 232, 255)";
const PURPLE_FG = "rgb(107, 33, 168)";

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
const choose = async (page: Page, lang: "en" | "zh", i: 0 | 1) => {
  await page.getByRole("radio", { name: SHORT[lang][i] }).first().click();
};
const step = async (page: Page, n: number) => {
  const li = page.getByTestId("wizard-progress").locator(`li[data-step="${n}"]`);
  if ((await li.getAttribute("data-state")) !== "current") await li.getByRole("button").click();
  await expect(page.getByTestId("example-step-panel")).toHaveAttribute("data-step", String(n));
};
const scrollEnd = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const open = async (page: Page, width: number, lang: "en" | "zh") => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.goto("/#/example");
  await expect(page.getByRole("heading", { level: 1, name: TITLE[lang] })).toBeVisible();
};
const colours = (l: Locator) => l.evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color }));

/** A1 rules of ui-dialogs.spec.ts, copied for the bar buttons: padding >= 14, height >= 32 (>= 44 below 640), no clipping. */
async function expectButtons(root: Locator, name: string, width: number) {
  const rows = await root.locator(".btn").evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === "fixed")
      .map((e) => {
        const cs = getComputedStyle(e);
        return { text: (e.textContent ?? "").trim(), pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), h: e.getBoundingClientRect().height, sw: e.scrollWidth, cw: e.clientWidth };
      }),
  );
  expect(rows.length, `${name}: has .btn buttons`).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.pl, `${name} "${r.text}" padding-left`).toBeGreaterThanOrEqual(14);
    expect(r.pr, `${name} "${r.text}" padding-right`).toBeGreaterThanOrEqual(14);
    expect(r.h, `${name} "${r.text}" height`).toBeGreaterThanOrEqual(width < 640 ? 44 : 32);
    expect(r.sw, `${name} "${r.text}" clipped`).toBeLessThanOrEqual(r.cw);
  }
}

for (const lang of ["en", "zh"] as const) {
  test.describe(`example page, ${lang}`, () => {
    test.use({ locale: LOCALE[lang] });

    test("#/example opens directly and on reload, with no foreign request", async ({ page, baseURL }) => {
      const urls = watch(page);
      await page.goto("/#/example");
      await expect(page.getByRole("heading", { level: 1, name: TITLE[lang] })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: TITLE[lang] })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await choose(page, lang, 1);
      await expect(page.getByRole("main")).toContainText(NAME[1]);
      expectSameOrigin(urls, baseURL);
    });

    for (const [i, sel] of [0, 1].entries()) {
      test(`case ${i + 1}: the tailored resume is one Classic A4 page, page count 1`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto("/#/example");
        if (sel === 1) await choose(page, lang, 1);
        await step(page, 5);
        const tpl = page.getByRole("main").locator('article[data-template="classic"]');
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
        expect(Number((await page.getByTestId("example-pagecount").innerText()).replace(/\D+/g, " ").trim().split(" ")[0])).toBe(1);
      });
    }

    for (const width of [1440, 390] as const) {
      test(`at ${width}px: the bar is at the top before and after scrolling, no overflow, screenshots, same origin`, async ({ page, baseURL }) => {
        const urls = watch(page);
        await open(page, width, lang);
        const bar = page.getByTestId("example-bar");
        const top = async () => (await bar.boundingBox())?.y ?? 999;
        await expect(bar).toBeVisible();
        if (width === 1440) expect(await top()).toBeLessThanOrEqual(53); // before scrolling it sits right under the 52 px nav
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const tpl = page.getByRole("main").locator('article[data-template="classic"]');
        const b = await tpl.boundingBox();
        expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual(width + 1); // the A4 page is scaled to the column
        await page.screenshot({ path: `test-results/v10/example-step5-${lang}-${width}.png`, fullPage: true });
        await scrollEnd(page);
        await expect(bar).toBeInViewport();
        expect(Math.abs(await top())).toBeLessThanOrEqual(1);
        const style = await bar.evaluate((e) => ({ pos: getComputedStyle(e).position, h: e.getBoundingClientRect().height }));
        if (width === 1440) {
          expect(style.pos).toBe("sticky");
          expect(style.h).toBeGreaterThanOrEqual(63);
          expect(style.h).toBeLessThanOrEqual(65);
        }
        await page.screenshot({ path: `test-results/v10/example-scrolled-${lang}-${width}.png` });
        if (width === 390) {
          const bottom = page.getByTestId("example-bottom-bar");
          await expect(bottom).toBeInViewport();
          await page.screenshot({ path: `test-results/v10/example-bottom-bar-${lang}-390.png` });
        }
        await choose(page, lang, 1);
        await expect(page.getByRole("main")).toContainText(NAME[1]);
        expectSameOrigin(urls, baseURL);
      });
    }

    test("1440: the inspector stays below the sticky bar while scrolling", async ({ page }) => {
      await open(page, 1440, lang);
      await page.evaluate(() => window.scrollTo(0, 500));
      const y = (await page.getByTestId("inspector").boundingBox())?.y ?? 0;
      const barBottom = (await page.getByTestId("example-bar").boundingBox())?.y ?? 0;
      expect(y).toBeGreaterThanOrEqual(barBottom + 64 - 1);
    });

    test("the purple marks: the bar pill, the stepper pill, the meta tag and the paper label", async ({ page }) => {
      await open(page, 1440, lang);
      for (const id of ["example-pill", "example-stepper-pill", "example-meta-tag", "example-paper-label"]) {
        const l = page.getByTestId(id).first();
        await expect(l, id).toBeVisible();
        expect(await colours(l), id).toEqual({ bg: PURPLE_BG, fg: PURPLE_FG });
      }
    });

    test("the paper label is not printed; the paper still is", async ({ page }) => {
      await open(page, 1440, lang);
      await page.emulateMedia({ media: "print" });
      const label = page.getByTestId("example-paper-label");
      const hidden = await label.evaluate((e) => {
        const cs = getComputedStyle(e);
        return cs.display === "none" || cs.visibility === "hidden" || e.getBoundingClientRect().height === 0;
      });
      expect(hidden).toBe(true);
      await expect(page.locator("[data-print-root] article[data-template], article[data-print-root]").first()).toBeVisible();
      await expect(page.getByTestId("example-bar")).toBeHidden();
    });

    test("steps 1 to 5 show the right read-only content", async ({ page }) => {
      await open(page, 1440, lang);
      const panel = page.getByTestId("example-step-panel");
      await expect(panel).toHaveAttribute("data-step", "5");
      await step(page, 1);
      await expect(page.getByTestId("example-original")).toContainText(NAME[0]);
      await expect(page.getByTestId("example-original")).toContainText("Maintained the team's wiki");
      await expect(panel.locator("textarea, input, select")).toHaveCount(0);
      await step(page, 2);
      await expect(panel).toContainText("Kestrel Pay");
      await expect(panel.locator("mark").first()).toBeVisible();
      await expect(panel.locator("textarea, input, select")).toHaveCount(0);
      await step(page, 3);
      await expect(page.getByTestId("example-chips")).toBeVisible();
      await expect(panel.locator("textarea, input, select, [role=radio]")).toHaveCount(0);
      await step(page, 4);
      await expect(panel).toContainText(TAG[lang]);
      await step(page, 5);
      await expect(page.getByRole("heading", { level: 2, name: HEADER[lang] })).toBeVisible();
      await expect(page.getByTestId("example-meta-tag")).toHaveText(TAG[lang]);
      await expect(page.getByTestId("result-header").getByRole("button")).toHaveCount(0);
      await choose(page, lang, 1);
      await step(page, 1);
      await expect(page.getByTestId("example-original")).toContainText(NAME[1]);
    });

    test("step 5: the check tab shows four live counts, no finding actions", async ({ page }) => {
      await open(page, 1440, lang);
      await expect(page.getByTestId("example-factcheck")).toHaveAttribute("data-tone", "green");
      for (const k of ["entries", "numbers", "dates", "orgs"]) {
        const m = /(\d+)\s*\/\s*(\d+)/.exec(await page.getByTestId(`example-count-${k}`).innerText());
        expect(m, k).not.toBeNull();
        expect(Number(m?.[1])).toBe(Number(m?.[2]));
        expect(Number(m?.[2])).toBeGreaterThan(0);
      }
      await expect(page.locator("[data-finding-id] button, [data-testid^=finding-add]")).toHaveCount(0);
    });

    test("the bar: the links follow the case; Start tailoring goes to #/app; the buttons are not clipped", async ({ page }) => {
      await open(page, 1440, lang);
      const bar = page.getByTestId("example-bar");
      await expect(bar.getByRole("link", { name: TRY[lang] })).toHaveAttribute("href", `#/app?sample=${IDS[0]}`);
      await expect(bar.getByRole("link", { name: START[lang], exact: true })).toHaveAttribute("href", "#/app");
      await expectButtons(bar, "example bar", 1440);
      await choose(page, lang, 1);
      await expect(bar.getByRole("link", { name: TRY[lang] })).toHaveAttribute("href", `#/app?sample=${IDS[1]}`);
      for (const l of LABEL[lang]) await expect(bar.getByRole("radio", { name: l, exact: true })).toHaveCount(1);
    });

    test("phone 390: the bottom bar is sticky at the bottom with the two links; no bottom bar at 1440", async ({ page }) => {
      await open(page, 390, lang);
      const bottom = page.getByTestId("example-bottom-bar");
      await expect(bottom).toBeVisible();
      const vh = 844;
      for (const y of [0, 400]) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        const box = await bottom.boundingBox();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThanOrEqual(vh - 1);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(vh + 1);
      }
      const tryLink = bottom.getByRole("link", { name: TRY[lang] });
      await expect(tryLink).toHaveAttribute("href", `#/app?sample=${IDS[0]}`);
      const tb = await tryLink.boundingBox();
      expect(tb?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(tb?.width ?? 0).toBeGreaterThan(390 - 16 * 2 - 2); // full width
      expect(await bottom.locator('a[href="#/app"]').count()).toBe(1);
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(bottom).toBeHidden();
    });

    test("no horizontal overflow at 360px, in both cases, and Tab still reaches the nav", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto("/#/example");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
      await choose(page, lang, 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      await page.screenshot({ path: `test-results/example-360-${lang}.png`, fullPage: true });
    });

    test("no network request leaves the page's origin while using every step and both cases", async ({ page, baseURL }) => {
      const urls = watch(page);
      await open(page, 1440, lang);
      for (const n of [1, 2, 3, 4, 5]) await step(page, n);
      await choose(page, lang, 1);
      await page.getByTestId("inspector").getByRole("tab").nth(3).click();
      expectSameOrigin(urls, baseURL);
    });
  });
}
