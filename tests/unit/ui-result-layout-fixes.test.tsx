// resume-sg#96 (ui-result-layout-fixes): the new Export reason with its English plural, the amber summary line and the 没问题 action on
// name lines, the paper scale guard in jsdom, the page-count measurer, and the style rules of the paper, the phone menu and the 1200 px
// result page. Fake fetch, fake key, synthetic data. Real layout (centring, shadow width, scale, scroll) is checked in the e2e specs.
// Hooks: `.doc-canvas` around the preview, data-testid="inspector-summary" with data-tone="red" | "amber" | "neutral",
// data-testid="count-check", the Export trigger with `title` and aria-describedby set to the reason.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { factCheck } from "../../src/ai/factCheck.ts";
import { computeFit } from "../../src/features/tailor/fit.tsx";
import en from "../../src/i18n/en.ts";
import zh from "../../src/i18n/zh.ts";
import { mdEnOutput, mdOriginal } from "../fixtures/markdown-resume.ts";
import { ORIGINAL_EN, amberOutput, apiOutput, emptyOutput, redOutput, validOutput } from "../fixtures/tailor-flow.ts";
import type { TailorOutput } from "../../src/ai/types.ts";
import { leafValues } from "./dict-helpers.ts";
import { exportTrigger, generateBtn, generateResult, norm, resetStores, resultView, scriptedApi, startFlow } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const LANGS = ["en", "zh"] as const;
const DICT = { en, zh } as unknown as Record<L, Record<string, string>>;
const css = (f: string) => readFileSync(`src/styles/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

const REASON = {
  en: (n: number) => (n === 1 ? "Fix the 1 red item to export" : `Fix the ${n} red items to export`),
  zh: (n: number) => `先处理 ${n} 条红色项，才能导出`,
} as const;
const STILL = {
  en: (n: number) => (n === 1 ? "1 item still needs your check" : `${n} items still need your check`),
  zh: (n: number) => `还有 ${n} 条请你确认`,
} as const;
const READY = { en: "Ready to export.", zh: "可以导出了" } as const;
const summary = () => norm(screen.getByTestId("inspector-summary").textContent ?? "");

/** redOutput has one red number; a second made-up number in another bullet gives two. */
function twoRed(): TailorOutput {
  const o = redOutput();
  const b = o.resume.experience[1]?.bullets[0];
  if (b) b.text = `${b.text.replace(/[.。]$/, "")}, saving 47% of the cost.`;
  return o;
}

/** One name line: a translated company that is not in the name table (resume-sg#49), nothing else open. */
async function nameLineResult(lang: L) {
  const out = emptyOutput();
  out.resume.experience = [
    {
      id: "e1", company: "Xinghe Demo Technology Co., Ltd.", title: "Backend lead", location: "", start: "2021", end: "Present",
      source: "星河示范科技有限公司 后端技术负责人 2021.03 – 至今", bullets: [],
    },
  ];
  scriptedApi([() => apiOutput(out)]);
  startFlow(lang, { original: "星河示范科技有限公司 后端技术负责人 2021.03 – 至今", jd: "Any job", outputLang: "English" });
  fireEvent.click(generateBtn(lang));
  await resultView();
}

for (const lang of LANGS) {
  const d = DICT[lang];
  describe(`criteria 2 and 5: the Export reason, ${lang}`, () => {
    it("n = 1: the tooltip and the described reason are the new reason; the editor's old key is not used", async () => {
      await generateResult(lang, redOutput(), { outputLang: "English" });
      const trigger = exportTrigger(lang);
      expect(trigger.disabled).toBe(true);
      expect(trigger.getAttribute("title")).toBe(REASON[lang](1));
      const ids = (trigger.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.map((id) => norm(document.getElementById(id)?.textContent ?? "")).join(" ")).toContain(REASON[lang](1));
      expect(trigger.getAttribute("title")).not.toBe(d["flow.export.reason"]); // the editor keeps that key
    });
    it("n = 2: the real n, the plural in English", async () => {
      const out = twoRed();
      const reds = factCheck(ORIGINAL_EN, out, { outputLang: "en" }).filter((f) => f.level === "red").length;
      expect(reds, "fixture: two red findings").toBe(2);
      await generateResult(lang, out, { outputLang: "English" });
      expect(exportTrigger(lang).getAttribute("title")).toBe(REASON[lang](2));
      expect(within(screen.getByTestId("result-header")).getByText(REASON[lang](2))).toBeTruthy();
    });
    it("the editor keeps flow.export.reason", () => {
      expect(d["flow.export.reason"]).toBeTruthy();
    });
  });

  describe(`criterion 4: the summary line, ${lang}`, () => {
    it("red open: the red line as today", async () => {
      await generateResult(lang, redOutput(), { outputLang: "English" });
      expect(screen.getByTestId("inspector-summary").getAttribute("data-tone")).toBe("red");
      expect(summary()).not.toContain(READY[lang]);
      expect(summary()).not.toContain(STILL[lang](1));
    });
    it("no red, amber open: n items still need your check, not the ready line; 导出 stays enabled", async () => {
      const findings = factCheck(ORIGINAL_EN, amberOutput(), { outputLang: "en" });
      expect(findings.some((f) => f.level === "red"), "fixture: no red").toBe(false);
      const n = findings.filter((f) => f.level === "amber").length;
      expect(n, "fixture: amber items").toBeGreaterThanOrEqual(1);
      await generateResult(lang, amberOutput(), { outputLang: "English" });
      expect(summary()).toContain(STILL[lang](n));
      expect(summary()).not.toContain(READY[lang]);
      expect(screen.getByTestId("inspector-summary").getAttribute("data-tone")).toBe("amber");
      expect(exportTrigger(lang).disabled).toBe(false);
    });
    it("several amber items: the plural count; handling each one shows the ready line only after the last", async () => {
      const findings = factCheck(mdOriginal, mdEnOutput(), { outputLang: "en" });
      expect(findings.some((f) => f.level === "red"), "fixture: no red").toBe(false);
      const n = findings.filter((f) => f.level === "amber").length;
      expect(n, "fixture: at least two amber items").toBeGreaterThanOrEqual(2);
      scriptedApi([() => apiOutput(mdEnOutput())]);
      startFlow(lang, { original: mdOriginal, outputLang: "English" });
      fireEvent.click(generateBtn(lang));
      await resultView();
      expect(summary()).toContain(STILL[lang](n));
      let left = n;
      for (let guard = 0; guard < 40 && left > 0; guard++) {
        const card = document.querySelector<HTMLElement>("[data-finding-id]:not(.done)");
        if (!card) break;
        const btn = within(card).queryByTestId("finding-add") ?? within(card).queryAllByRole("button").find((b) => norm(b.textContent ?? "") === norm(d["flow.keepOk"] ?? "")) ?? within(card).getAllByRole("button")[0];
        fireEvent.click(btn as HTMLElement);
        left = document.querySelectorAll("[data-finding-id].amber:not(.done)").length;
        if (left > 0) {
          expect(summary(), "not ready while an amber item is open").not.toContain(READY[lang]);
          expect(summary()).toContain(STILL[lang](left));
        }
      }
      expect(left).toBe(0);
      expect(summary()).toContain(READY[lang]);
      expect(screen.getByTestId("inspector-summary").getAttribute("data-tone")).toBe("neutral");
    });
    it("an amber name line gets the 没问题 action and counts as open until it is used", async () => {
      await nameLineResult(lang);
      const line = screen.getByTestId("finding-add-name").closest<HTMLElement>("[data-finding-id]");
      expect(line, "the name line card").toBeTruthy();
      // the fixture also holds a translated amber line, so count what is open instead of assuming 1
      const n = document.querySelectorAll("[data-finding-id].amber:not(.done)").length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(summary()).toContain(STILL[lang](n));
      expect(summary()).not.toContain(READY[lang]);
      const ok = within(line as HTMLElement).getByRole("button", { name: d["flow.keepOk"] });
      fireEvent.click(ok);
      expect(summary()).not.toContain(STILL[lang](n));
      if (n === 1) expect(summary()).toContain(READY[lang]);
      else expect(summary()).toContain(STILL[lang](n - 1));
    });
    it("an amber name line also stops counting once the name is added to the table", async () => {
      await nameLineResult(lang);
      const n = document.querySelectorAll("[data-finding-id].amber:not(.done)").length;
      expect(summary()).toContain(STILL[lang](n));
      fireEvent.click(screen.getByTestId("finding-add-name"));
      expect(summary()).not.toContain(STILL[lang](n));
    });
  });

  describe(`criterion 1: the paper in jsdom, ${lang}`, () => {
    it("the paper sits inside .doc-canvas; with a 0 width the scale stays 1 (no zoom on any wrapper)", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const canvas = document.querySelector<HTMLElement>(".doc-canvas");
      const root = document.querySelector<HTMLElement>("[data-print-root]");
      expect(canvas && root && canvas.contains(root)).toBe(true);
      for (let e: HTMLElement | null = root as HTMLElement; e && e !== canvas?.parentElement; e = e.parentElement) {
        expect(["", "1"], `zoom on ${e.tagName}.${e.className}`).toContain(e.style.zoom);
        expect(e.style.transform, `transform on ${e.tagName}.${e.className}`).toBe("");
      }
    });
  });
}

describe("criterion 1: the page-count measurer measures the paper as the visible preview does", () => {
  it("its ancestors carry every class between .tpl-stage and .doc-canvas of the visible preview, and .doc-canvas itself", async () => {
    await generateResult("en", validOutput(), { outputLang: "English" });
    const visible: string[] = [];
    const stage = document.querySelector<HTMLElement>(".doc-canvas .tpl-stage") as HTMLElement;
    expect(stage).toBeTruthy();
    for (let e: HTMLElement | null = stage; e; e = e.parentElement) {
      visible.push(...Array.from(e.classList));
      if (e.classList.contains("doc-canvas")) break;
    }
    let outer: HTMLElement | null = null;
    const append = Element.prototype.appendChild;
    vi.spyOn(Element.prototype, "appendChild").mockImplementation(function (this: Element, node: Node) {
      if (node instanceof HTMLElement && node.style.cssText.includes("-10000px")) outer = node;
      return append.call(this, node);
    } as typeof Element.prototype.appendChild);
    computeFit(validOutput(), [], {}, [], ORIGINAL_EN, "Not included", "classic", "en");
    vi.restoreAllMocks();
    expect(outer, "the off-screen measurer was built").toBeTruthy();
    const host = (outer as unknown as HTMLElement).querySelector<HTMLElement>(".tpl-stage");
    expect(host, "the measurer has a .tpl-stage").toBeTruthy();
    const measured: string[] = [];
    for (let e: HTMLElement | null = host; e; e = e.parentElement) measured.push(...Array.from(e.classList));
    expect(measured, "the measurer sits inside a .doc-canvas").toContain("doc-canvas");
    for (const c of visible) expect(measured, `class ${c} of the visible preview`).toContain(c);
  });
});

describe("criteria 1, 6 and 9: style rules", () => {
  const app = css("app.css");
  const rules = [...app.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: (m[1] ?? "").trim(), body: m[2] ?? "" }));
  const shadow = (body: string) => /box-shadow:\s*(?!none)[^;}]+/.test(body);

  it(".doc-canvas and .tpl-stage carry no shadow; some rule under .doc-canvas puts a shadow on the paper's wrapper", () => {
    for (const r of rules) {
      const sels = r.sel.split(",").map((s) => s.trim());
      for (const s of sels) {
        if (/\.doc-canvas$/.test(s) || /\.tpl-stage$/.test(s)) expect(shadow(r.body), `"${s}" must not carry a shadow`).toBe(false);
      }
    }
    expect(rules.some((r) => /\.doc-canvas\s+\S/.test(r.sel) && shadow(r.body) && !/\.pg|\.tpl|\[data-page\]|tpl-stage/.test(r.sel)), "a wrapper rule under .doc-canvas with a shadow").toBe(true);
  });
  it("no `scale` or `translate` property anywhere in app.css (src/templates/print.css does not reset them)", () => {
    expect(app).not.toMatch(/(^|[;{\s])(scale|translate)\s*:/);
  });
  it("below 1024 px every export menu item is at least 44 px high (in the existing not-all min-width 1024 block)", () => {
    const at = app.indexOf("@media not all and (min-width: 1024px)");
    expect(at, "the phone block exists").toBeGreaterThan(-1);
    let depth = 0;
    let end = at;
    for (let i = app.indexOf("{", at); i < app.length; i++) {
      if (app[i] === "{") depth++;
      if (app[i] === "}" && --depth === 0) {
        end = i;
        break;
      }
    }
    const block = app.slice(at, end);
    const inner = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: (m[1] ?? "").trim(), body: m[2] ?? "" }));
    expect(inner.some((r) => /export-menu/.test(r.sel) && /(?:min-)?height:\s*44px/.test(r.body)), "an .export-menu rule with 44px").toBe(true);
  });
  it("the result page is at most 1200 px wide with 32 px side padding (owner, second message)", () => {
    expect(rules.some((r) => /max-width:\s*1200px/.test(r.body) && /padding(?:-inline)?:\s*0 32px|padding-left:\s*32px/.test(r.body))).toBe(true);
  });
  it("the media widths stay 1024, 760 and 640", () => {
    const widths = new Set([...app.matchAll(/@media[^{]*\((?:min|max)-width:\s*([\d.]+)px\)/g)].map((m) => m[1]));
    for (const w of widths) expect(["1023", "1023.98", "1024", "760", "759", "759.98", "640", "639", "639.98"], `media width ${w}`).toContain(w);
  });
});

describe("criteria 2, 4 and 5: both dictionaries", () => {
  const all = { en: leafValues(en).map(norm), zh: leafValues(zh).map(norm) };
  it("the English reason has a singular and a plural form (two keys); the Chinese keeps one", () => {
    expect(all.en.some((v) => /^Fix the (1|\{n\}) red item to export$/.test(v))).toBe(true);
    expect(all.en.some((v) => v === "Fix the {n} red items to export")).toBe(true);
    expect(all.zh.some((v) => v === "先处理 {n} 条红色项，才能导出")).toBe(true);
  });
  it("the amber summary has a singular and a plural form in English and one form in Chinese; the ready line stays", () => {
    expect(all.en.some((v) => v === "1 item still needs your check")).toBe(true);
    expect(all.en.some((v) => v === "{n} items still need your check")).toBe(true);
    expect(all.zh.some((v) => v === "还有 {n} 条请你确认")).toBe(true);
    expect(all.en).toContain("Ready to export.");
    expect(all.zh.some((v) => v.includes("可以导出了"))).toBe(true);
  });
});
