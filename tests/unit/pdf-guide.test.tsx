// resume-sg#74 (pdf-guide): "Save as PDF" first opens an in-page dialog that explains the browser's print window.
// Criteria 1 to 8 (unit). Hooks the builder must provide: the dialog is role="dialog" aria-modal="true" named by its title
// (aria-labelledby); buttons in it are named "Open the print window" / "打开打印窗口", "Cancel" / "取消" and a close
// button whose name matches /close|关闭/i; the checkbox is role="checkbox" named "Don't show this again on this visit" /
// "这次不再提示". The toolbar button is the one that opened the dialog and gets focus back.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../src/i18n/en.ts";
import zh from "../../src/i18n/zh.ts";
import { ORIGINAL_EN, crossZhOutput, redOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { leafValues, shape } from "./dict-helpers.ts";
import { TXT, generateResult, main, norm, resetStores } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const ORIGINAL_TITLE = "Original Page Title";
beforeEach(() => {
  resetStores();
  document.title = ORIGINAL_TITLE;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

const T = {
  en: {
    title: "Save as PDF",
    body: `Your browser's print window opens next. Set the destination to "Save as PDF", then click Save. Most browsers remember this for next time.`,
    open: "Open the print window",
    cancel: "Cancel",
    again: /Don.t show this again on this visit/,
  },
  zh: {
    title: "保存为 PDF",
    body: "接下来会打开浏览器的打印窗口。在里面把目标选成「另存为 PDF」，再点「保存」。浏览器一般会记住这个选择，下次不用再选。",
    open: "打开打印窗口",
    cancel: "取消",
    again: /这次不再提示/,
  },
} as const;

const UAS = {
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (iPad; CPU OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  other: "SomeUnknownBrowser/1.0",
} as const;
type Key = "chromeEdge" | "safari" | "firefox" | "ios" | "android" | "other";
const WANT: Record<Key, { en: string; zh: string }> = {
  chromeEdge: { en: "Destination → Save as PDF", zh: "「目标打印机」→「另存为 PDF」" },
  safari: { en: "PDF (bottom left) → Save as PDF", zh: "左下角「PDF」→「存储为 PDF」" },
  firefox: { en: "Destination → Save to PDF", zh: "「目标」→「保存为 PDF」" },
  ios: { en: "tap Share at the top → Save to Files", zh: '点顶部的「分享」→「存储到"文件"」' },
  android: { en: "tap the printer at the top → Save as PDF", zh: "点顶部的打印机 →「另存为 PDF」" },
  other: { en: `choose "Save as PDF" or "Microsoft Print to PDF" as the printer`, zh: "在打印机列表里选「另存为 PDF」或「Microsoft Print to PDF」" },
};
const CASES: [keyof typeof UAS, Key][] = [
  ["chrome", "chromeEdge"],
  ["edge", "chromeEdge"],
  ["safari", "safari"],
  ["firefox", "firefox"],
  ["iphone", "ios"],
  ["ipad", "ios"],
  ["android", "android"],
  ["other", "other"],
];

const pdfBtn = (ui: L) => within(main()).getByRole("button", { name: TXT[ui].exportPdf }) as HTMLButtonElement;
const dialog = () => screen.getByRole("dialog");
const dText = () => norm(dialog().textContent ?? "");
const dBtn = (name: string | RegExp) => within(dialog()).getByRole("button", { name });
const closeBtn = () => dBtn(/close|关闭/i);
const focusables = () =>
  Array.from(dialog().querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]")).filter(
    (e) => e.getAttribute("tabindex") !== "-1" && !(e as HTMLButtonElement).disabled,
  );
function openGuide(ui: L) {
  const b = pdfBtn(ui);
  b.focus();
  fireEvent.click(b);
  return b;
}
const spyPrint = () => vi.spyOn(window, "print").mockImplementation(() => undefined);
const storageSnapshot = () => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]);

for (const ui of ["en", "zh"] as const) {
  const t = T[ui];

  describe(`criterion 1: the guide dialog replaces the immediate print, UI ${ui}`, () => {
    it("clicking Save as PDF opens an aria-modal dialog and does not print or call window.confirm", async () => {
      const print = spyPrint();
      const confirm = vi.spyOn(window, "confirm").mockImplementation(() => true);
      await generateResult(ui, validOutput(), { outputLang: "English" });
      expect(screen.queryByRole("dialog")).toBeNull();
      openGuide(ui);
      expect(dialog().getAttribute("aria-modal")).toBe("true");
      expect(print).not.toHaveBeenCalled();
      expect(confirm).not.toHaveBeenCalled();
    });

    it("focus moves into the dialog and Tab / Shift+Tab wrap inside it", async () => {
      spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      expect(dialog().contains(document.activeElement)).toBe(true);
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

  describe(`criterion 2: title and body, UI ${ui}`, () => {
    it("the dialog is named by its title and holds the body text exactly", async () => {
      spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      expect(screen.getByRole("dialog", { name: t.title })).toBeTruthy();
      expect(within(dialog()).getByRole("heading", { name: t.title })).toBeTruthy();
      expect(dText()).toContain(norm(t.body));
    });
  });

  describe(`criterion 3: one line for the current browser, UI ${ui}`, () => {
    for (const [ua, key] of CASES) {
      it(`user agent "${ua}" shows the ${key} line and no other`, async () => {
        vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(UAS[ua]);
        spyPrint();
        await generateResult(ui, validOutput(), { outputLang: "English" });
        openGuide(ui);
        const text = dText();
        expect(text).toContain(norm(WANT[key][ui]));
        for (const other of Object.keys(WANT) as Key[]) if (other !== key) expect(text, `${ua}: must not show ${other}`).not.toContain(norm(WANT[other][ui]));
      });
    }
  });

  describe(`criterion 4: the buttons, UI ${ui}`, () => {
    it("the main button calls window.print() exactly once and closes the dialog", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      fireEvent.click(dBtn(t.open));
      expect(print).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("Cancel never prints, closes the dialog and returns focus to the button", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      const b = openGuide(ui);
      fireEvent.click(dBtn(t.cancel));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(print).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(b);
    });

    it("Esc never prints, closes the dialog and returns focus to the button", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      const b = openGuide(ui);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(print).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(b);
    });

    it("the ✕ button never prints, closes the dialog and returns focus to the button", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      const b = openGuide(ui);
      fireEvent.click(closeBtn());
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(print).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(b);
    });
  });

  describe(`criterion 5: "don't show this again on this visit", UI ${ui}`, () => {
    it("is unchecked at first; once checked and printed, the next Save as PDF prints at once", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      const box = within(dialog()).getByRole("checkbox", { name: t.again }) as HTMLInputElement;
      expect(box.checked).toBe(false);
      fireEvent.click(box);
      fireEvent.click(dBtn(t.open));
      expect(print).toHaveBeenCalledTimes(1);
      fireEvent.click(pdfBtn(ui));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(print).toHaveBeenCalledTimes(2);
    });

    it("without the tick, the dialog shows again every time", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      fireEvent.click(dBtn(t.open));
      openGuide(ui);
      expect(dialog()).toBeTruthy();
      expect(print).toHaveBeenCalledTimes(1);
    });

    it("writes nothing to sessionStorage, localStorage or cookies", async () => {
      spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      const before = storageSnapshot();
      openGuide(ui);
      fireEvent.click(within(dialog()).getByRole("checkbox", { name: t.again }));
      fireEvent.click(dBtn(t.open));
      fireEvent.click(pdfBtn(ui));
      expect(storageSnapshot()).toBe(before);
    });

    it("after a reload (fresh modules) the dialog shows again", async () => {
      const print = spyPrint();
      await generateResult(ui, validOutput(), { outputLang: "English" });
      openGuide(ui);
      fireEvent.click(within(dialog()).getByRole("checkbox", { name: t.again }));
      fireEvent.click(dBtn(t.open));
      cleanup();
      resetStores();
      vi.resetModules();
      const fresh = await import("./flow-helpers.tsx");
      await fresh.generateResult(ui, validOutput(), { outputLang: "English" });
      print.mockClear();
      fireEvent.click(within(fresh.main()).getByRole("button", { name: fresh.TXT[ui].exportPdf }));
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(print).not.toHaveBeenCalled();
    });
  });

  describe(`criterion 6: the title while printing, UI ${ui}`, () => {
    const cases: [string, "English" | "中文", "resume-en" | "resume-zh"][] = [
      ["output English", "English", "resume-en"],
      ["output Chinese", "中文", "resume-zh"],
    ];
    for (const [label, outLang, want] of cases) {
      const make = () =>
        outLang === "English"
          ? generateResult(ui, validOutput(), { outputLang: "English" })
          : generateResult(ui, crossZhOutput(), { original: ORIGINAL_EN, outputLang: "中文" });
      it(`${label}: document.title is ${want} during print and the old title returns on afterprint`, async () => {
        const seen: string[] = [];
        vi.spyOn(window, "print").mockImplementation(() => void seen.push(document.title));
        await make();
        const before = document.title; // the app sets its own page title; the guide must put it back
        expect(before).not.toMatch(/^resume-/);
        openGuide(ui);
        fireEvent.click(dBtn(t.open));
        expect(seen).toEqual([want]);
        window.dispatchEvent(new Event("afterprint"));
        expect(document.title).toBe(before);
      });
      it(`${label}: the old title also returns when window.print() throws`, async () => {
        vi.spyOn(window, "print").mockImplementation(() => {
          throw new Error("print blocked");
        });
        // a throw out of a React handler is reported on window; the title must be back whether or not it is rethrown
        const swallow = (e: ErrorEvent) => e.preventDefault();
        window.addEventListener("error", swallow);
        try {
          await make();
          const before = document.title;
          openGuide(ui);
          try {
            fireEvent.click(dBtn(t.open));
          } catch {
            // may reach the test
          }
          expect(document.title).toBe(before);
        } finally {
          window.removeEventListener("error", swallow);
        }
      });
    }
  });

  describe(`criterion 7: label and gate, UI ${ui}`, () => {
    it("the button label is the new one", async () => {
      await generateResult(ui, validOutput(), { outputLang: "English" });
      expect(within(main()).getByRole("button", { name: ui === "en" ? "Save as PDF" : "保存为 PDF" })).toBeTruthy();
      expect(within(main()).queryByRole("button", { name: "另存为 PDF" })).toBeNull();
    });
    it("with an open red item the button stays disabled and opens no dialog", async () => {
      const print = spyPrint();
      await generateResult(ui, redOutput(), { outputLang: "English" });
      expect(pdfBtn(ui).disabled).toBe(true);
      fireEvent.click(pdfBtn(ui));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(print).not.toHaveBeenCalled();
    });
  });

  describe(`criterion 8: no network, UI ${ui}`, () => {
    it("opening the guide, printing and cancelling make no request", async () => {
      spyPrint();
      const api = await generateResult(ui, validOutput(), { outputLang: "English" });
      const calls = api.fetch.mock.calls.length;
      openGuide(ui);
      fireEvent.click(dBtn(t.cancel));
      openGuide(ui);
      fireEvent.click(dBtn(t.open));
      expect(api.fetch.mock.calls.length).toBe(calls);
    });
  });
}

describe("criterion 7: dictionaries", () => {
  it("the Chinese button label is 保存为 PDF; the English one stays Save as PDF", () => {
    expect((zh as unknown as Record<string, string>)["flow.export.pdf"]).toBe("保存为 PDF");
    expect((en as unknown as Record<string, string>)["flow.export.pdf"]).toBe("Save as PDF");
  });
});

describe("criterion 8: strings and dependencies", () => {
  it("both dictionaries have the same shape and every new string in both languages", () => {
    expect(shape(zh)).toEqual(shape(en));
    const all = { en: leafValues(en).map(norm), zh: leafValues(zh).map(norm) };
    for (const lang of ["en", "zh"] as const) {
      const need = [T[lang].title, T[lang].body, T[lang].open, T[lang].cancel, ...Object.values(WANT).map((w) => w[lang])].map(norm);
      for (const s of need) expect(all[lang].some((v) => v.includes(s)), `${lang}: ${s}`).toBe(true);
    }
    expect(all.en.some((v) => /Don.t show this again on this visit/.test(v))).toBe(true);
    expect(all.zh.some((v) => v.includes("这次不再提示"))).toBe(true);
  });
  it("no new dependency and no change to src/templates, src/security, src/privacy or public", () => {
    let changed: string;
    try {
      changed = execSync("git diff --name-only origin/main", { encoding: "utf8" });
    } catch {
      return; // no origin/main in this checkout
    }
    expect(changed.split("\n").filter((p) => /^(public|src\/security|src\/templates|src\/privacy)\//.test(p))).toEqual([]);
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, unknown>;
    const base = JSON.parse(execSync("git show origin/main:package.json", { encoding: "utf8" })) as Record<string, unknown>;
    expect(pkg.dependencies).toEqual(base.dependencies);
    expect(pkg.devDependencies).toEqual(base.devDependencies);
  });
});
