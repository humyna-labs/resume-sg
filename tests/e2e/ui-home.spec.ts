// resume-sg#92 (ui-home, brief v11): the Apple-style home page at 1440, 390 and 360 px in zh and en.
// - the h1 and the sub break only at clause boundaries (each clause is a no-wrap span that stays on one line);
// - no horizontal overflow at 360; the v10 A clipping check (expectButtons, as in ui-dialogs.spec.ts) on the home buttons;
// - the hero, trust line, product shot and tiles have their testids; the phone trust line is the shorter one;
// - full-page screenshots go to test-results/v11/home-<lang>-<width>.png (git-ignored; the operator attaches them to the PR).
// Static page: nothing is mocked, no real AI call.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const LOCALE = { en: "en-US", zh: "zh-CN" } as const;
const WIDTHS = [1440, 390, 360] as const;
const H1 = { en: "A resume for every job.", zh: "每个岗位，一份对口的简历。" } as const;
const TRUST = {
  en: { full: "Free · No sign-up · We don't keep your resume", phone: "Free · No sign-up · We don't keep your resume" },
  zh: { full: "免费 · 无需注册 · 我们不保存你的简历", phone: "免费 · 无需注册 · 不保存你的简历" },
} as const;
const strip = (x: string) => x.replace(/[\s·]+/g, "");

/** A1/A5 (v10): every visible .btn in `root` has padding-inline >= 14, height >= 32 (>= 44 below 640) and a label that is not clipped. */
async function expectButtons(root: Locator, name: string, width: number) {
  const rows = await root.locator(".btn").evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => {
        const cs = getComputedStyle(e);
        return { text: (e.textContent ?? "").trim(), pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), h: e.getBoundingClientRect().height, sw: e.scrollWidth, cw: e.clientWidth };
      }),
  );
  expect(rows.length, `${name}: the home page has .btn buttons (hero and closing band)`).toBeGreaterThan(1);
  for (const r of rows) {
    expect(r.pl, `${name} "${r.text}" padding-left`).toBeGreaterThanOrEqual(14);
    expect(r.pr, `${name} "${r.text}" padding-right`).toBeGreaterThanOrEqual(14);
    expect(r.h, `${name} "${r.text}" height`).toBeGreaterThanOrEqual(width < 640 ? 44 : 32);
    expect(r.sw, `${name} "${r.text}" clipped`).toBeLessThanOrEqual(r.cw);
  }
}

/** Each clause span of the heading or paragraph is no-wrap and sits on one line; lines start only at a clause. */
async function expectClauseBreaks(el: Locator, name: string, viewport: number) {
  const rows = await el.evaluate((root) => {
    const spans = Array.from(root.querySelectorAll(":scope > span")) as HTMLElement[];
    const lh = parseFloat(getComputedStyle(root).lineHeight);
    return spans.map((s) => {
      const r = s.getBoundingClientRect();
      return { text: (s.textContent ?? "").trim(), ws: getComputedStyle(s).whiteSpace, rects: s.getClientRects().length, h: r.height, right: r.right, left: r.left, lh };
    });
  });
  expect(rows.length, `${name}: one span per clause`).toBeGreaterThanOrEqual(1);
  for (const r of rows) {
    expect(r.ws, `${name} "${r.text}" white-space`).toBe("nowrap");
    expect(r.rects, `${name} "${r.text}" is one box`).toBe(1);
    expect(r.h, `${name} "${r.text}" is one line high`).toBeLessThan(r.lh * 1.5);
    expect(r.left, `${name} "${r.text}" starts inside the viewport`).toBeGreaterThanOrEqual(-0.5);
    expect(r.right, `${name} "${r.text}" ends inside the viewport`).toBeLessThanOrEqual(viewport + 0.5);
  }
}

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
  await page.goto("/#/");
}

for (const lang of ["en", "zh"] as const) {
  test.describe(`ui-home ${lang}`, () => {
    test.use({ locale: LOCALE[lang] });

    for (const width of WIDTHS) {
      test(`${width}px: clause breaks, no horizontal scroll, buttons not clipped, testids`, async ({ page }) => {
        await open(page, width);
        const main = page.getByRole("main");
        const h1 = page.getByRole("heading", { level: 1 });
        await expect(h1).toHaveText(H1[lang]);
        await expectClauseBreaks(h1, `h1 ${lang} ${width}`, width);
        await expectClauseBreaks(page.locator("main p.sub"), `sub ${lang} ${width}`, width);
        if (lang === "zh" && width <= 390) {
          // phone: 每个岗位， / 一份对口的简历。 are two lines
          const tops = await h1.evaluate((root) => Array.from(root.querySelectorAll(":scope > span")).map((s) => Math.round(s.getBoundingClientRect().top)));
          expect(new Set(tops).size, "h1 clauses on two lines").toBe(2);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth), "no horizontal scroll").toBeLessThanOrEqual(width);
        await expectButtons(main, `home ${lang} ${width}`, width);

        // testids and the trust line (the phone text below 640 px)
        await expect(page.getByTestId("home-hero")).toBeVisible();
        await expect(page.getByTestId("home-shot")).toBeVisible();
        for (const n of [1, 2, 3]) {
          await expect(page.getByTestId(`home-reason-${n}`)).toBeVisible();
          await expect(page.getByTestId(`home-step-${n}`)).toBeVisible();
        }
        const trust = (await page.getByTestId("home-trust").innerText()).trim();
        expect(strip(trust)).toBe(strip(width < 640 ? TRUST[lang].phone : TRUST[lang].full));
        // the old claims are gone
        await expect(main.getByText(lang === "zh" ? "不存你的任何数据" : "We store nothing")).toHaveCount(0);
        await expect(main.getByText(/AI\s*→/)).toHaveCount(0);
        // CTAs
        await expect(main.getByRole("link", { name: lang === "zh" ? "开始定制" : "Start", exact: true }).first()).toHaveAttribute("href", "#/app");
        await expect(main.getByRole("link", { name: lang === "zh" ? "看个例子 ›" : "See an example ›" })).toHaveAttribute("href", "#/example");
      });
    }

    test("the h1 is one colour: no child span with its own colour", async ({ page }) => {
      await open(page, 1440);
      const colours = await page.getByRole("heading", { level: 1 }).evaluate((h) => [h, ...Array.from(h.querySelectorAll("*"))].map((e) => getComputedStyle(e).color));
      expect(new Set(colours).size).toBe(1);
      expect(colours[0]).toBe("rgb(29, 29, 31)");
    });

    test("the nav order is links, then the language switch, then the Start pill", async ({ page }) => {
      await open(page, 1440);
      const bar = page.getByRole("banner").first();
      const xs = await Promise.all(
        [
          bar.getByRole("link", { name: lang === "zh" ? "联系我们" : "Contact" }),
          bar.locator("button", { hasText: lang === "zh" ? "EN" : "中文" }),
          bar.getByRole("link", { name: lang === "zh" ? "开始定制" : "Start", exact: true }),
        ].map(async (l) => (await l.boundingBox())?.x ?? -1),
      );
      expect(xs[0]).toBeLessThan(xs[1] as number);
      expect(xs[1]).toBeLessThan(xs[2] as number);
    });

    for (const width of [1440, 390] as const) {
      test(`screenshot ${width}`, async ({ page }) => {
        await open(page, width);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(H1[lang]);
        await expect(page.getByTestId("home-shot")).toBeVisible(); // fails today: the screenshot must show the v11 page
        await page.screenshot({ path: `test-results/v11/home-${lang}-${width}.png`, fullPage: true });
      });
    }
  });
}
