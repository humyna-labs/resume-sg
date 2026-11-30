/* eslint-disable @typescript-eslint/no-non-null-assertion -- the elements and the MediaBox exist, checked by the expects before */
// resume-sg#96 criterion 8: "print unchanged". The result page is printed (print media and page.pdf) at 1440, 768 and 390
// (at 390 also with 核对 selected), for Classic and Modern, English and Chinese output, a 1-page resume, a 2-page resume and one
// with a long unbroken token in the header, and compared with the editor's print of the same resume and template (Edit result,
// viewport 1440; the editor's print path was not changed by #88): root at (0, 0), width 794, every page 794 x 1123 with the same
// rounded box, the same font sizes and line heights inside the root, no box-shadow, transform, zoom, scale or translate on the
// root, its pages or any ancestor, the same page count, an A4 MediaBox (595 x 842 within 1 pt) and the same extracted text.
// A difference in print fails the test: fix the CSS, not the comparison. No pixel comparison (no new dependency).
// Hooks: [data-print-root], [data-page] inside it, data-testid="resume-editor" after "Edit result".
// No real AI call: the Anthropic endpoint is faked; the key is fake. Synthetic data only.
import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { mdEnOutput, mdOriginal, mdZhOutput } from "../fixtures/markdown-resume.ts";
import { longRoles, shortRoles, synth } from "../fixtures/page-fit.ts";
import { apiBody } from "../fixtures/tailor-flow.ts";
import type { TailorOutput } from "../../src/ai/types.ts";
import { compact, mediaBox, pageCount, pdfText } from "./pdf-text.ts";

const API = "https://api.anthropic.com/v1/messages";
const KEY = "sk-ant-fakekey-abcd3f9a";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
// The editor labels the paper in the UI language, the result page in the output language: the UI language follows the output language.
const LOCALE = { English: "en-US", 中文: "zh-CN" } as const;
const TOKEN = `Q${"x".repeat(72)}`; // a long unbroken token in the header (basics.location is not fact-checked)

type Tpl = "classic" | "modern";
interface Case {
  id: string;
  lang: "English" | "中文";
  make: () => { out: TailorOutput; original: string };
}
const withToken = (o: TailorOutput): TailorOutput => {
  o.resume.basics.location = TOKEN;
  return o;
};
const CASES: Case[] = [
  { id: "en-1page", lang: "English", make: () => { const fx = synth(shortRoles()); return { out: fx.output, original: fx.original }; } },
  { id: "en-2pages", lang: "English", make: () => { const fx = synth(longRoles(6, 6, { long: true })); return { out: fx.output, original: fx.original }; } },
  { id: "en-token", lang: "English", make: () => ({ out: withToken(mdEnOutput()), original: mdOriginal }) },
  { id: "zh-1page", lang: "中文", make: () => ({ out: mdZhOutput(), original: mdOriginal }) },
  { id: "zh-token", lang: "中文", make: () => ({ out: withToken(mdZhOutput()), original: mdOriginal }) },
];
const TPL_NAME: Record<Tpl, RegExp> = { classic: /^(Classic|经典)$/, modern: /^(Modern|清新)$/ };

async function generate(page: Page, c: Case): Promise<void> {
  const { out, original } = c.make();
  await page.route(API, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: apiBody(JSON.stringify(out)) });
  });
  await page.goto("/#/app");
  await page.getByLabel(/^(Your current resume|你的原始简历)/).fill(original);
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^(Job description|职位描述)/).fill("Senior Backend Engineer, payments. Requirements: Java, Kafka, settlement.");
  await page.getByTestId("step-next").click();
  await page.getByRole("radio", { name: c.lang === "中文" ? /^中文$/ : /^english$/i }).first().click();
  await page.getByTestId("step-next").click();
  await page.getByLabel(/^Anthropic API key/).fill(KEY);
  await page.getByRole("button", { name: /^(Generate tailored resume|生成定制简历)$/ }).click();
  await expect(page.getByTestId("tailor-result")).toBeVisible({ timeout: 30_000 });
}

interface Snap {
  root: { x: number; y: number; w: number };
  pages: { x: number; y: number; w: number; h: number }[];
  fonts: string[];
  plain: string[]; // every shadow, transform, zoom, scale or translate on the root, its pages or an ancestor
  text: string;
  pdf: { w: number; h: number; pages: number; text: string };
}

/** Everything the print shows, measured in print media. */
async function snapshot(page: Page): Promise<Snap> {
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.scrollTo(0, 0)); // the page may be scrolled after generating; the print starts at the top
  const root = page.locator("[data-print-root]");
  await expect(root, "the paper is printed").toBeVisible();
  const dom = await page.evaluate(() => {
    const r = document.querySelector<HTMLElement>("[data-print-root]")!;
    const rb = r.getBoundingClientRect();
    const round = (n: number) => Math.round(n);
    const pages = Array.from(r.querySelectorAll<HTMLElement>("[data-page]")).map((p) => {
      const b = p.getBoundingClientRect();
      return { x: round(b.x), y: round(b.y), w: round(b.width), h: round(b.height) };
    });
    const fonts = Array.from(r.querySelectorAll<HTMLElement>("*")).map((e) => {
      const cs = getComputedStyle(e);
      return `${e.tagName.toLowerCase()} ${cs.fontSize} ${cs.lineHeight}`;
    });
    const plain: string[] = [];
    const els: HTMLElement[] = [r, ...Array.from(r.querySelectorAll<HTMLElement>("[data-page]"))];
    for (let e = r.parentElement; e; e = e.parentElement) els.push(e);
    for (const e of els) {
      const cs = getComputedStyle(e) as CSSStyleDeclaration & { zoom: string; scale: string; translate: string };
      const name = `${e.tagName.toLowerCase()}${e.className ? `.${String(e.className).split(/\s+/).join(".")}` : ""}`;
      if (cs.boxShadow !== "none") plain.push(`${name} box-shadow ${cs.boxShadow}`);
      if (cs.transform !== "none") plain.push(`${name} transform ${cs.transform}`);
      if (cs.zoom !== "1") plain.push(`${name} zoom ${cs.zoom}`);
      if (cs.scale !== "none") plain.push(`${name} scale ${cs.scale}`);
      if (cs.translate !== "none") plain.push(`${name} translate ${cs.translate}`);
    }
    return { root: { x: round(rb.x), y: round(rb.y), w: round(rb.width) }, pages, fonts, plain, text: (r.textContent ?? "").replace(/\s+/g, " ").trim() };
  });
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const box = mediaBox(pdf);
  expect(box, "the PDF has a MediaBox").not.toBeNull();
  return { ...dom, pdf: { w: box!.w, h: box!.h, pages: pageCount(pdf), text: compact(pdfText(pdf)) } };
}

/** The shape every print must have, on its own. */
function expectPaper(s: Snap, label: string) {
  expect(s.root, `${label}: root at (0, 0), 794 wide`).toEqual({ x: 0, y: 0, w: 794 });
  expect(s.pages.length, `${label}: at least one page`).toBeGreaterThanOrEqual(1);
  for (const p of s.pages) expect([p.w, p.h], `${label}: each page 794 x 1123`).toEqual([794, 1123]);
  expect(s.plain, `${label}: no shadow, transform, zoom, scale or translate`).toEqual([]);
  expect(Math.abs(s.pdf.w - 595), `${label}: MediaBox width`).toBeLessThanOrEqual(1);
  expect(Math.abs(s.pdf.h - 842), `${label}: MediaBox height`).toBeLessThanOrEqual(1);
  expect(s.pdf.text.length, `${label}: the PDF has real text`).toBeGreaterThan(20);
}

// The editor's print of the same resume and template: the reference. One per case and template, computed once per worker.
const refs = new Map<string, Snap>();
async function reference(browser: Browser, c: Case, tpl: Tpl): Promise<Snap> {
  const key = `${c.id}/${tpl}`;
  const hit = refs.get(key);
  if (hit) return hit;
  const ctx = await browser.newContext({ locale: LOCALE[c.lang], viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await generate(page, c);
  await page.getByTestId("result-header").getByRole("button", { name: /^(Edit result|编辑结果)$/ }).click();
  await expect(page.getByTestId("resume-editor")).toBeVisible();
  const sw = page.getByTestId("resume-preview").getByRole("radio", { name: TPL_NAME[tpl] }).or(page.getByTestId("resume-preview").getByRole("button", { name: TPL_NAME[tpl] })).first();
  await sw.click();
  await expect(page.getByTestId("resume-preview")).toHaveAttribute("data-template", tpl).catch(() => undefined);
  const snap = await snapshot(page);
  await ctx.close();
  expectPaper(snap, `editor ${key}`);
  refs.set(key, snap);
  return snap;
}

async function resultPrint(browser: Browser, c: Case, tpl: Tpl, width: number, checkTab: boolean): Promise<Snap> {
  const ctx = await browser.newContext({ locale: LOCALE[c.lang], viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await generate(page, c);
  await page.getByTestId("tailor-toolbar").getByRole("radio", { name: TPL_NAME[tpl] }).click();
  await expect(page.getByTestId("resume-preview")).toHaveAttribute("data-template", tpl);
  if (checkTab) await page.getByRole("tab", { name: /^(Check|核对)/ }).or(page.getByRole("radio", { name: /^(Check|核对)/ })).first().click();
  const snap = await snapshot(page);
  await ctx.close();
  return snap;
}

function expectSame(a: Snap, ref: Snap, label: string) {
  expectPaper(a, label);
  expect(a.pages, `${label}: the same rounded page boxes`).toEqual(ref.pages);
  expect(a.fonts, `${label}: the same font sizes and line heights`).toEqual(ref.fonts);
  expect(a.text, `${label}: the same text`).toBe(ref.text);
  expect(a.pdf.pages, `${label}: the same page count`).toBe(ref.pdf.pages);
  expect(a.pdf.text, `${label}: the same extracted PDF text`).toBe(ref.pdf.text);
}

test.describe("resume-sg#96 criterion 8: the result page prints the paper as the editor does", () => {
  test.setTimeout(120_000);
  for (const width of [1440, 768, 390] as const) {
    for (const tpl of ["classic", "modern"] as const) {
      for (const c of CASES) {
        test(`${c.id} ${tpl} at ${width}px`, async ({ browser }) => {
          const ref = await reference(browser, c, tpl);
          const got = await resultPrint(browser, c, tpl, width, false);
          expectSame(got, ref, `result ${c.id}/${tpl}@${width}`);
        });
      }
    }
  }
  for (const tpl of ["classic", "modern"] as const) {
    const c = CASES[0]!;
    test(`${c.id} ${tpl} at 390px with 核对 selected: the paper still prints`, async ({ browser }) => {
      const ref = await reference(browser, c, tpl);
      const got = await resultPrint(browser, c, tpl, 390, true);
      expectSame(got, ref, `result ${c.id}/${tpl}@390 (核对)`);
    });
  }
  test("the 2-page fixture really has 2 pages, and the 1-page one has 1 (the comparison covers both)", async ({ browser }) => {
    expect((await reference(browser, CASES[0]!, "classic")).pages).toHaveLength(1);
    expect((await reference(browser, CASES[1]!, "classic")).pages).toHaveLength(2);
  });
});
