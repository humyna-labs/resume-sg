// resume-sg#88 (ui-result-layout, brief v10.1 parts C and D): header with the Export menu, document pane and inspector
// with one segmented control, one-column phone layout, tokens. Fake fetch, fake key, synthetic data.
// Hooks the builder provides (besides the ones in flow-helpers.tsx):
//  - data-testid="result-header" (h2 title, meta line, actions), data-testid="inspector" (the sticky pane, its header holds the tablist)
//  - the export menu: trigger = button named 导出 / Export (aria-haspopup="menu", aria-expanded), popup role="menu",
//    items role="menuitem" named exactly 保存为 PDF / 下载 Markdown (hints "A4 · n 页" and ".md" are outside the name)
//  - data-testid="count-check" (the 核对 capsule) and data-testid="inspector-summary", each with data-tone="red" | "neutral"
//    (the capsule shows "✓" when nothing is open)
//  - the phone control (简历 / 核对 / 改动 / 更多) is rendered only below 1024 px, decided with window.matchMedia
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { TXT, exportTrigger, generateResult, main, mainText, menuMd, menuPdf, norm, openExport, resetStores } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const LANGS = ["en", "zh"] as const;
const css = (f: string) => readFileSync(`src/styles/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

const T = {
  en: {
    title: "Tailored result", tabs: ["Check", "Changes", "Not included", "Match"], tpl: ["Classic", "Modern"],
    phone: ["Resume", "Check", "Changes", "More"], more: "More", fix: /^Fix the 1 red item to export$/,
    summary: "Fix or delete it before you export", tag: "AI-generated · check every line before you send it",
    exampleTag: "Example result (no AI call)",
  },
  zh: {
    title: "定制结果", tabs: ["核对", "改动", "未放入", "匹配"], tpl: ["经典", "清新"],
    phone: ["简历", "核对", "改动", "更多"], more: "更多", fix: /^先处理 1 条红色项，才能导出$/,
    summary: "导出前要先改回或删掉", tag: "AI 生成 · 投递前请逐条核对", exampleTag: "示例结果（未调用 AI）",
  },
} as const;

/** A viewport emulator for matchMedia: evaluates (min|max)-width queries against `width` and fires change listeners. */
function viewport(width: number) {
  let w = width;
  const subs = new Set<{ mq: MediaQueryList; fn: (e: MediaQueryListEvent) => void }>();
  const matches = (q: string) => {
    const parts = [...q.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)];
    if (parts.length === 0) return false;
    return parts.every((m) => (m[1] === "min" ? w >= Number(m[2]) : w <= Number(m[2])));
  };
  vi.stubGlobal("matchMedia", (q: string) => {
    const mq = {
      media: q,
      get matches() { return matches(q); },
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => subs.add({ mq: mq as unknown as MediaQueryList, fn }),
      removeEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => { for (const s of subs) if (s.fn === fn) subs.delete(s); },
      addListener: (fn: (e: MediaQueryListEvent) => void) => subs.add({ mq: mq as unknown as MediaQueryList, fn }),
      removeListener: (fn: (e: MediaQueryListEvent) => void) => { for (const s of subs) if (s.fn === fn) subs.delete(s); },
      onchange: null, dispatchEvent: () => false,
    };
    return mq as unknown as MediaQueryList;
  });
  return {
    resize(next: number) {
      w = next;
      act(() => { for (const s of subs) s.fn({ matches: matches(s.mq.media), media: s.mq.media } as MediaQueryListEvent); });
    },
  };
}
const segs = (lang: L) => {
  const names = T[lang].phone;
  const all = [...screen.queryAllByRole("tab"), ...screen.queryAllByRole("radio")];
  return names.map((n) => all.find((e) => (e.textContent ?? "").trim().startsWith(n)));
};
const visiblePanels = () => screen.queryAllByRole("tabpanel").filter((p) => !p.hasAttribute("hidden"));

for (const lang of LANGS) {
  const t = T[lang];
  const c = TXT[lang];

  describe(`C: header actions and their order, ${lang}`, () => {
    it("the header holds the h2 title, the meta line with the AI tag, then 修改输入, 编辑结果, 导出 in that order", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const header = screen.getByTestId("result-header");
      expect(within(header).getByRole("heading", { level: 2, name: t.title })).toBeTruthy();
      expect(document.querySelectorAll("h1")).toHaveLength(1);
      expect(norm(header.textContent ?? "")).toContain(norm(t.tag));
      const names = within(header).getAllByRole("button").map((b) => (b.textContent ?? "").trim());
      expect(names.map((n) => n.replace(/\s*▾$/, ""))).toEqual([c.editInput, c.editResult, c.export]);
      expect(header.closest("[data-testid=tailor-toolbar]")).toBeNull();
    });
    it("the 原始输入 / Original input card and the toolbar row above the preview are gone", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(mainText()).not.toMatch(/原始输入|Original input/);
      const bar = screen.getByTestId("tailor-toolbar");
      expect(within(bar).queryByRole("button", { name: new RegExp(c.export) })).toBeNull();
      expect(bar.closest("[data-testid=result-header]")).toBeNull();
      expect(bar.contains(screen.getByTestId("page-count"))).toBe(true);
    });
    it("exactly one step-heading and one resume-preview on step 5", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(screen.getAllByTestId("step-heading")).toHaveLength(1);
      expect(screen.getAllByTestId("resume-preview")).toHaveLength(1);
      expect(document.querySelectorAll("[data-print-root]")).toHaveLength(1);
    });
  });

  describe(`C: the export menu, ${lang}`, () => {
    it("closed at first; 导出 opens role=menu with two menuitems named exactly", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(screen.queryByRole("menu")).toBeNull();
      const trigger = exportTrigger(lang);
      expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      openExport(lang);
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      const menu = screen.getByRole("menu");
      expect(within(menu).getAllByRole("menuitem").map((i) => i.getAttribute("aria-label") ?? i.textContent)).toHaveLength(2);
      expect(menuPdf(lang)).toBeTruthy();
      expect(menuMd(lang)).toBeTruthy();
      expect(menu.textContent).toMatch(lang === "en" ? /A4 · [12] pages?/ : /A4 · [12] 页/);
    });
    it("ArrowDown on the trigger opens it and focuses the first item; arrows move; Escape closes and returns focus", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const trigger = exportTrigger(lang);
      trigger.focus();
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      const menu = screen.getByRole("menu");
      const items = within(menu).getAllByRole("menuitem");
      expect(document.activeElement).toBe(items[0]);
      fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowDown" });
      expect(document.activeElement).toBe(items[1]);
      fireEvent.keyDown(items[1] as HTMLElement, { key: "ArrowUp" });
      expect(document.activeElement).toBe(items[0]);
      fireEvent.keyDown(items[0] as HTMLElement, { key: "Escape" });
      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
    it("Enter and Space on the trigger open it (the click a browser sends)", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const trigger = exportTrigger(lang);
      trigger.focus();
      fireEvent.keyDown(trigger, { key: "Enter" });
      fireEvent.keyDown(trigger, { key: " " });
      // jsdom turns neither key into a click: the component must accept the keys itself or through click; both end open
      if (!screen.queryByRole("menu")) fireEvent.click(trigger);
      expect(screen.getByRole("menu")).toBeTruthy();
    });
    it("a red item open: 导出 is disabled, the reason sits under the actions, clicking opens nothing", async () => {
      await generateResult(lang, redOutput(), { outputLang: "English" });
      const trigger = exportTrigger(lang);
      expect(trigger.disabled).toBe(true);
      expect(trigger.getAttribute("title") ?? "", "#96: the tooltip is the new reason with the real n").toMatch(t.fix);
      expect(within(screen.getByTestId("result-header")).getByText(t.fix)).toBeTruthy();
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      expect(screen.queryByRole("menu")).toBeNull();
    });
    it("no red item: no reason line and 导出 is enabled", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(exportTrigger(lang).disabled).toBe(false);
      expect(mainText()).not.toMatch(/先处理 \d+ 条红色项|Fix the \d+ red item/);
    });
  });

  describe(`C: segmented control ARIA and arrow keys, ${lang}`, () => {
    it("the template switch is a radiogroup of 2 radios; arrow keys move the selection", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const bar = screen.getByTestId("tailor-toolbar");
      const group = within(bar).getByRole("radiogroup");
      const radios = within(group).getAllByRole("radio");
      expect(radios.map((r) => (r.textContent ?? "").trim())).toEqual([...t.tpl]);
      expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false"]);
      (radios[0] as HTMLElement).focus();
      fireEvent.keyDown(radios[0] as HTMLElement, { key: "ArrowRight" });
      expect(screen.getByTestId("resume-preview").getAttribute("data-template")).toBe("modern");
      const after = within(group).getAllByRole("radio");
      expect(after.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true"]);
      expect(document.activeElement).toBe(after[1]);
      fireEvent.keyDown(after[1] as HTMLElement, { key: "ArrowLeft" });
      expect(screen.getByTestId("resume-preview").getAttribute("data-template")).toBe("classic");
    });
    it("the inspector is one tablist of 4 tabs with tabpanels; exactly one panel is visible; arrow keys move", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const insp = screen.getByTestId("inspector");
      const list = within(insp).getByRole("tablist");
      const tabs = within(list).getAllByRole("tab");
      expect(tabs).toHaveLength(4);
      expect(screen.getAllByRole("tablist")).toHaveLength(1);
      tabs.forEach((tab, i) => expect((tab.textContent ?? "").trim().startsWith(t.tabs[i] as string)).toBe(true));
      expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
      expect(visiblePanels()).toHaveLength(1);
      expect(tabs[0]?.getAttribute("aria-controls")).toBe(visiblePanels()[0]?.id);
      (tabs[0] as HTMLElement).focus();
      fireEvent.keyDown(tabs[0] as HTMLElement, { key: "ArrowRight" });
      const now = within(list).getAllByRole("tab");
      expect(now[1]?.getAttribute("aria-selected")).toBe("true");
      expect(document.activeElement).toBe(now[1]);
      expect(visiblePanels()).toHaveLength(1);
      fireEvent.keyDown(now[1] as HTMLElement, { key: "End" });
      expect(within(list).getAllByRole("tab")[3]?.getAttribute("aria-selected")).toBe("true");
      expect(visiblePanels()).toHaveLength(1);
    });
    it("both switches use the one Segmented component: the same container and segment classes", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const a = within(screen.getByTestId("tailor-toolbar")).getByRole("radiogroup");
      const b = within(screen.getByTestId("inspector")).getByRole("tablist");
      expect(a.className).toBeTruthy();
      expect(a.className.split(/\s+/).filter((x) => x.startsWith("seg"))).toEqual(
        b.className.split(/\s+/).filter((x) => x.startsWith("seg")),
      );
      expect(a.className).toMatch(/seg/);
    });
  });

  describe(`C: inspector counts and colours, ${lang}`, () => {
    it("with a red item: the 核对 capsule and the summary are red and the summary says to fix or delete", async () => {
      await generateResult(lang, redOutput(), { outputLang: "English" });
      const cap = screen.getByTestId("count-check");
      expect(cap.getAttribute("data-tone")).toBe("red");
      expect(cap.textContent).toContain("1");
      const sum = screen.getByTestId("inspector-summary");
      expect(sum.getAttribute("data-tone")).toBe("red");
      expect(norm(sum.textContent ?? "")).toContain(norm(lang === "en" ? t.summary : t.summary));
    });
    it("with nothing open: the capsule is neutral and shows ✓, the summary is neutral", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const cap = screen.getByTestId("count-check");
      expect(cap.getAttribute("data-tone")).toBe("neutral");
      expect(cap.textContent).toContain("✓");
      expect(screen.getByTestId("inspector-summary").getAttribute("data-tone")).toBe("neutral");
      expect(norm(screen.getByTestId("inspector-summary").textContent ?? "")).not.toContain(norm(t.summary));
      // #96 criterion 4: the ready line shows when nothing red or amber is open
      expect(norm(screen.getByTestId("inspector-summary").textContent ?? "")).toContain(lang === "en" ? "Ready to export." : "可以导出了");
    });
    it("handling the red item turns both neutral", async () => {
      await generateResult(lang, redOutput(), { outputLang: "English" });
      const f = document.querySelector<HTMLElement>("[data-finding-id][data-level=red], [data-finding-id]");
      const keep = within(screen.getByTestId("inspector")).getAllByRole("button", { name: c.keep })[0];
      expect(f && keep).toBeTruthy();
      fireEvent.click(keep as HTMLElement);
      expect(screen.getByTestId("count-check").getAttribute("data-tone")).toBe("neutral");
      expect(screen.getByTestId("inspector-summary").getAttribute("data-tone")).toBe("neutral");
    });
    it("the Changes and Not included capsules carry counts and the Match tab carries none", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const tabs = within(screen.getByTestId("inspector")).getAllByRole("tab");
      expect(tabs[1]?.textContent).toMatch(/\d/);
      expect(tabs[2]?.textContent).toMatch(/\d/);
      expect(tabs[3]?.textContent).not.toMatch(/\d/);
    });
  });

  describe(`C: the phone layout, ${lang}`, () => {
    it("at 1440 there is no phone control (no 更多 / More segment)", async () => {
      viewport(1440);
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(segs(lang)[3]).toBeUndefined();
      expect(screen.getAllByRole("tab")).toHaveLength(4);
    });
    it("below 1024: 简历 / 核对 / 改动 / 更多, starting on 简历; one visible pane; the preview stays mounted", async () => {
      viewport(390);
      await generateResult(lang, redOutput(), { outputLang: "English" });
      const s = segs(lang);
      expect(s.every(Boolean)).toBe(true);
      expect(s[0]?.getAttribute("aria-checked") ?? s[0]?.getAttribute("aria-selected")).toBe("true");
      expect(screen.getAllByTestId("resume-preview")).toHaveLength(1);
      expect(document.querySelectorAll("[data-print-root]")).toHaveLength(1);
      fireEvent.click(s[1] as HTMLElement);
      expect(screen.getAllByTestId("resume-preview")).toHaveLength(1);
      expect(document.querySelectorAll("[data-finding-id]").length).toBeGreaterThan(0);
      expect(screen.getByTestId("tailor-result")).toBeTruthy();
    });
    it("更多 holds Not included and Match and adds no second visible tabpanel", async () => {
      viewport(390);
      await generateResult(lang, validOutput(), { outputLang: "English" });
      fireEvent.click(segs(lang)[3] as HTMLElement);
      expect(visiblePanels().length).toBeLessThanOrEqual(1);
      expect(mainText()).toMatch(lang === "en" ? /Not included/ : /未放入/);
      expect(mainText()).toMatch(lang === "en" ? /Match/ : /匹配/);
    });
    it("the action buttons are in the header and 导出 stays reachable; the media change from 1440 to 390 is followed", async () => {
      const vp = viewport(1440);
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(segs(lang)[3]).toBeUndefined();
      vp.resize(390);
      expect(segs(lang)[3]).toBeTruthy();
      expect(within(screen.getByTestId("result-header")).getByRole("button", { name: new RegExp(`^${c.export}`) })).toBeTruthy();
      vp.resize(1440);
      expect(segs(lang)[3]).toBeUndefined();
      expect(screen.getAllByRole("tab")).toHaveLength(4);
    });
  });

  describe(`C: below the grid, ${lang}`, () => {
    it("the autosave note, Clear all and exactly one Delete all my data stay on step 5", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      expect(screen.getByTestId("autosave-note")).toBeTruthy();
      expect(within(main()).getAllByRole("button", { name: lang === "en" ? /^Clear all$/ : /^清除全部$/ })).toHaveLength(1);
      expect(within(main()).getAllByRole("button", { name: lang === "en" ? /^Delete all my data$/ : /^删除我的所有数据$/ })).toHaveLength(1);
      expect(screen.getByTestId("autosave-note").textContent).toMatch(lang === "en" ? /2 hours/ : /2 小时/);
    });
  });
}

describe("D: tokens and styles", () => {
  const tokens = css("tokens.css");
  const app = css("app.css");
  it("tokens.css defines --r-card 18px, --seg-bg and --danger #d70015", () => {
    expect(tokens).toMatch(/--r-card:\s*18px/);
    expect(tokens).toMatch(/--seg-bg:\s*rgba\(\s*118\s*,\s*118\s*,\s*128\s*,\s*\.12\s*\)/);
    expect(tokens).toMatch(/--danger:\s*#d70015/i);
    expect(app.toLowerCase()).not.toContain("#d70015");
  });
  it("the grid is minmax(0,1fr) and 384px with a 24px gap, one column below 1024px", () => {
    expect(app).toMatch(/grid-template-columns:\s*minmax\(\s*0\s*,\s*1fr\s*\)\s*384px/);
    expect(app).toMatch(/@media[^{]*\((?:max-width:\s*1023(?:\.98)?px|min-width:\s*1024px)\)/);
    expect(app).toMatch(/gap:\s*(?:var\(--[\w-]+\)|24px)/);
  });
  it("the inspector is sticky at 16px", () => {
    expect(app).toMatch(/position:\s*sticky;[^}]*top:\s*16px|top:\s*16px;[^}]*position:\s*sticky/);
    expect(app).toMatch(/max-height:[^;}]*(?:100vh|100dvh)/);
    expect(app).toMatch(/overflow-y:\s*auto/);
  });
  it("the pane card uses --r-card, a 56px header and a hairline; the segmented control is 32px with 28px segments", () => {
    expect(app).toMatch(/border-radius:\s*var\(--r-card\)/);
    expect(app).toMatch(/height:\s*56px/);
    expect(app).toMatch(/background:\s*var\(--seg-bg\)/);
    expect(app).toMatch(/height:\s*32px[^}]*border-radius:\s*9px|border-radius:\s*9px[^}]*height:\s*32px/);
    expect(app).toMatch(/height:\s*28px[^}]*border-radius:\s*7px|border-radius:\s*7px[^}]*height:\s*28px/);
    expect(app).toMatch(/white-space:\s*nowrap/);
  });
  it("print: the header, inspector, menu and canvas grey are hidden or reset", () => {
    const all = `${app} ${css("print.css")}`;
    const printBlocks = [...all.matchAll(/@media print\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => m[1]).join(" ");
    expect(printBlocks).toMatch(/result-header|\.result-head|\.rhead/);
    expect(printBlocks).toMatch(/inspector|\.insp/);
    expect(printBlocks).toMatch(/display:\s*none/);
  });
});
