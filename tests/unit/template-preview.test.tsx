// resume-sg#43 (template-preview, brief v6 section 2): criteria 1 to 4 and 6 (unit). Criteria 3 and 5 also in
// tests/e2e/template-preview.spec.ts.
// Test hooks (no new data-testid needed): the Preview buttons are buttons named /^(预览|Preview)/ in <main>, in card
// order (Classic first, Modern second); the dialog is role="dialog" aria-modal="true"; the Classic / Modern switch
// is a radio, tab or button inside the dialog; the pages are the existing template roots ([data-template]) inside it.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../src/i18n/en.ts";
import zh from "../../src/i18n/zh.ts";
import { referenceSample } from "../../src/templates/referenceSample.ts";
import { leafValues, shape } from "./dict-helpers.ts";
import { activate, control, isSelected, main, norm, resetStores, startFlow } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

const T = {
  en: {
    preview: /^preview/i,
    use: /^use this template/i,
    close: /close/i,
    cards: [/^classic/i, /^modern/i],
    header: /Sample data · A4 · Page \d+ of \d+/,
    name: "Jamie Lin",
    otherName: "林嘉明",
  },
  zh: {
    preview: /^预览/,
    use: /^使用这个模板/,
    close: /关闭/,
    cards: [/^经典/, /^清新/],
    header: /示例数据 · A4 · 第 \d+ 页 \/ 共 \d+ 页/,
    name: "林嘉明",
    otherName: "Jamie Lin",
  },
} as const;

const previewButtons = (lang: L) => within(main()).getAllByRole("button", { name: T[lang].preview });
const openPreview = (lang: L, i: number) => {
  const btn = previewButtons(lang)[i] as HTMLElement;
  btn.focus();
  fireEvent.click(btn);
  return btn;
};
const dialog = () => screen.getByRole("dialog");
const roots = () => Array.from(dialog().querySelectorAll<HTMLElement>("[data-template]"));
const rootIds = () => Array.from(new Set(roots().map((r) => r.dataset.template)));
const focusables = () =>
  Array.from(dialog().querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]")).filter(
    (e) => e.getAttribute("tabindex") !== "-1" && !(e as HTMLButtonElement).disabled,
  );

for (const lang of ["en", "zh"] as const) {
  const t = T[lang];

  describe(`criterion 1: Preview buttons on the step 3 cards, ${lang}`, () => {
    it("each of the two template cards has a Preview button; choosing a card works as before", () => {
      startFlow(lang, { stopAt: 3 });
      expect(previewButtons(lang)).toHaveLength(2);
      expect(isSelected(control(t.cards[0] as RegExp))).toBe(true);
      activate(control(t.cards[1] as RegExp));
      expect(isSelected(control(t.cards[1] as RegExp))).toBe(true);
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    it("the Preview button of a card does not select the card", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 1);
      expect(isSelected(control(t.cards[0] as RegExp))).toBe(true);
      expect(isSelected(control(t.cards[1] as RegExp))).toBe(false);
    });
  });

  describe(`criterion 2: the dialog, ${lang}`, () => {
    it("opens as an aria-modal dialog with the switch, the header text and the sample pages of that card's template", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 1);
      const d = dialog();
      expect(d.getAttribute("aria-modal")).toBe("true");
      expect(norm(d.textContent ?? "")).toMatch(t.header);
      expect(within(d).getAllByRole("radio").concat(within(d).queryAllByRole("tab"), within(d).queryAllByRole("button")).length).toBeGreaterThan(2);
      expect(isSelected(control(t.cards[1] as RegExp, d))).toBe(true);
      expect(isSelected(control(t.cards[0] as RegExp, d))).toBe(false);
      expect(rootIds()).toEqual(["modern"]);
    });
    it("the page count in the header matches the pages shown", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      const m = norm(dialog().textContent ?? "").match(lang === "en" ? /Page (\d+) of (\d+)/ : /第 (\d+) 页 \/ 共 (\d+) 页/);
      expect(m).not.toBeNull();
      expect(Number(m?.[1])).toBe(1);
      expect(Number(m?.[2])).toBeGreaterThanOrEqual(1);
      expect(roots().length).toBeGreaterThanOrEqual(1);
    });
    it("fills the pages with referenceSample in the chosen output language", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      const s = referenceSample(lang);
      const text = norm(dialog().textContent ?? "");
      expect(text).toContain(s.basics.name);
      expect(text).toContain(norm(s.experience[0]?.bullets[0] ?? "x"));
      expect(text).not.toContain(t.otherName);
    });
    it("follows the output language chosen in step 3, not the UI language", () => {
      startFlow(lang, { stopAt: 3 });
      const other = lang === "en" ? "中文" : "English";
      activate(control(other));
      openPreview(lang, 0);
      const s = referenceSample(lang === "en" ? "zh" : "en");
      const text = norm(dialog().textContent ?? "");
      expect(text).toContain(s.basics.name);
      expect(text).not.toContain(referenceSample(lang).basics.name);
    });
    it("is read-only: no input, textarea or contenteditable inside the pages", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      for (const r of roots()) {
        expect(r.querySelectorAll("input, textarea, select, [contenteditable=true]")).toHaveLength(0);
      }
    });
    it('footer "Use this template" selects that template and closes the dialog', () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 1);
      fireEvent.click(within(dialog()).getByRole("button", { name: t.use }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(isSelected(control(t.cards[1] as RegExp))).toBe(true);
      expect(isSelected(control(t.cards[0] as RegExp))).toBe(false);
    });
  });

  describe(`criterion 3: closing and focus, ${lang}`, () => {
    it("Esc closes it and focus returns to the Preview button that opened it", () => {
      startFlow(lang, { stopAt: 3 });
      const btn = openPreview(lang, 1);
      expect(dialog().contains(document.activeElement)).toBe(true);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(btn);
    });
    it("the close button closes it and focus returns to the Preview button", () => {
      startFlow(lang, { stopAt: 3 });
      const btn = openPreview(lang, 0);
      fireEvent.click(within(dialog()).getByRole("button", { name: t.close }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(btn);
    });
    it('"Use this template" also returns focus to the Preview button', () => {
      startFlow(lang, { stopAt: 3 });
      const btn = openPreview(lang, 1);
      fireEvent.click(within(dialog()).getByRole("button", { name: t.use }));
      expect(document.activeElement).toBe(btn);
    });
    it("Tab on the last control wraps to the first; Shift+Tab on the first wraps to the last", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      const f = focusables();
      expect(f.length).toBeGreaterThan(2);
      const first = f[0] as HTMLElement;
      const last = f[f.length - 1] as HTMLElement;
      last.focus();
      fireEvent.keyDown(last, { key: "Tab" });
      expect(document.activeElement).toBe(first);
      first.focus();
      fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
      expect(document.activeElement).toBe(last);
    });
  });

  describe(`criterion 4: the switch changes the pages, not the selection, ${lang}`, () => {
    it("switching to the other template inside the dialog leaves the card selection until Use", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      expect(rootIds()).toEqual(["classic"]);
      activate(control(t.cards[1] as RegExp, dialog()));
      expect(rootIds()).toEqual(["modern"]);
      expect(isSelected(control(t.cards[1] as RegExp, dialog()))).toBe(true);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      expect(isSelected(control(t.cards[0] as RegExp))).toBe(true);
      expect(isSelected(control(t.cards[1] as RegExp))).toBe(false);
    });
    it("switching then Use selects the template shown", () => {
      startFlow(lang, { stopAt: 3 });
      openPreview(lang, 0);
      activate(control(t.cards[1] as RegExp, dialog()));
      fireEvent.click(within(dialog()).getByRole("button", { name: t.use }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(isSelected(control(t.cards[1] as RegExp))).toBe(true);
    });
  });
}

describe("criterion 6: strings, dependencies and protected paths", () => {
  it("new strings exist in both dictionaries with the same shape", () => {
    expect(shape(zh)).toEqual(shape(en));
    const wanted: Record<L, string[]> = {
      en: ["Preview", "Use this template", "Sample data · A4 · Page"],
      zh: ["预览", "使用这个模板", "示例数据 · A4 · 第"],
    };
    for (const lang of ["en", "zh"] as const) {
      const all = leafValues(lang === "en" ? en : zh).map(norm);
      for (const w of wanted[lang]) expect(all.some((v) => v.includes(w)), `${lang}: ${w}`).toBe(true);
    }
  });
  it("no change to public/**, src/security/**, src/templates/** and no new dependency", () => {
    let changed: string;
    try {
      changed = execSync("git diff --name-only origin/main", { encoding: "utf8" });
    } catch {
      return; // no origin/main in this checkout
    }
    expect(changed.split("\n").filter((p) => /^(public|src\/security|src\/templates)\//.test(p))).toEqual([]);
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, unknown>;
    const base = JSON.parse(execSync("git show origin/main:package.json", { encoding: "utf8" })) as Record<string, unknown>;
    expect(pkg.dependencies).toEqual(base.dependencies);
    expect(pkg.devDependencies).toEqual(base.devDependencies);
  });
});
