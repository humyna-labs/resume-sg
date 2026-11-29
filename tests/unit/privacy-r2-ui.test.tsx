// resume-sg#83 (security-r2-privacy), criteria 1, 3, 4, 5, 6 in the UI and the dictionaries. Synthetic data, fake keys.
// Hooks: data-testid="autosave-note" (the note, followed by its Clear all button), the "Delete all my data" button
// inside <main> on step 5, data-testid="delete-all-confirm" / "delete-all-cancel", "clear-key-confirm" / "clear-key-keep",
// data-testid="key-row" for the compact key row, data-testid="resume-editor" for the editor.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { getKey, isRemembered, setKey } from "../../src/security/keyStore.ts";
import { FAKE_KEY, emptyOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { SESSION_EN, SESSION_ZH } from "./info-pages-fixtures.ts";
import { flatEntries, leafValues } from "./dict-helpers.ts";
import { generateResult, main, mainText, norm, resetStores, resumeBox, startFlow, TXT } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const dict = { en: pick(enMod, "en"), zh: pick(zhMod, "zh") };

const SLOT = "jd2cv.session";
const KEY_SLOT = "jd2cv.apiKey";
const NOTE = {
  en: "Your input and result are kept in this tab so a refresh loses nothing, and cleared automatically after 2 hours. The browser's \"Reopen closed tab\" or \"Restore previous session\" may bring them back; on a shared computer click Clear all when you are done.",
  zh: "你的输入和结果会保存在这个标签页里，刷新不会丢失，超过 2 小时自动清除。浏览器的\"重新打开关闭的标签页\"或\"恢复上次会话\"可能会把它们找回来，在公用电脑上用完请点\"清除全部\"。",
} as const;
const EDITOR_SENTENCE = {
  en: "Changes you make in this editor are not saved; a refresh goes back to the result without them.",
  zh: "在这个编辑器里做的修改不会保存，刷新后会回到结果页，修改不会保留。",
} as const;
const OLD_MEMORY = { en: "Nothing is saved. Reloading the page clears the resume.", zh: "不会保存任何内容，刷新页面后简历会清空。" } as const;
const T = {
  en: { clear: /^Clear all$/, del: /^Delete all my data$/, keyAsk: "Also delete the key remembered on this device?", edClear: /^clear$/i },
  zh: { clear: /^清除全部$/, del: /^删除我的所有数据$/, keyAsk: "也删除这台设备上记住的 key？", edClear: /^清空$/ },
} as const;

const dialog = () => (screen.queryByRole("alertdialog") ?? screen.queryByRole("dialog")) as HTMLElement | null;
const currentStep = () => document.querySelector('[data-testid="wizard-progress"] [data-state="current"]')?.getAttribute("data-step");
const appKeys = (s: Storage) => Object.keys(s).filter((k) => k.startsWith("jd2cv"));
const clearBtn = (lang: L, root: HTMLElement = main()) => within(root).getByRole("button", { name: T[lang].clear });
const delBtn = (lang: L, root: HTMLElement = main()) => within(root).getByRole("button", { name: T[lang].del });
const note = () => screen.getByTestId("autosave-note");
/** #87: Clear all confirms first on the shell: title, body ending with the API key sentence, Clear (btn-danger), first focus on Cancel. */
function confirmClear(lang: L, withKey = false) {
  const d = dialog() as HTMLElement;
  expect(d).not.toBeNull();
  expect(within(d).getByRole("heading", { name: lang === "en" ? "Clear everything?" : "清除全部内容？" })).toBeTruthy();
  const tail = withKey ? (lang === "en" ? "You'll be asked about the API key next." : "API key 会另外问你。") : lang === "en" ? "Your API key stays." : "API key 不受影响。";
  expect(norm(d.textContent ?? "")).toContain(tail);
  const ok = within(d).getByRole("button", { name: lang === "en" ? "Clear" : "清除" });
  expect(ok.classList.contains("btn-danger")).toBe(true);
  expect(document.activeElement).toBe(within(d).getByRole("button", { name: lang === "en" ? "Cancel" : "取消" }));
  fireEvent.click(ok);
}
const stepNo = () => Number(currentStep());

async function toResult(lang: L, opts: Parameters<typeof generateResult>[2] = {}) {
  await generateResult(lang, validOutput(), opts);
  await waitFor(() => expect(sessionStorage.getItem(SLOT)).not.toBeNull(), { timeout: 3000 });
  expect(stepNo()).toBe(5);
}
async function toEditor(lang: L) {
  await toResult(lang);
  fireEvent.click(within(main()).getByRole("button", { name: TXT[lang].editResult }));
  await waitFor(() => expect(screen.getByTestId("resume-editor")).toBeTruthy());
}

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

describe("criterion 1 and 6: texts in both dictionaries", () => {
  it("both dictionaries have the same keys", () => {
    expect(Object.keys(dict.en).sort()).toEqual(Object.keys(dict.zh).sort());
  });
  for (const lang of ["en", "zh"] as const) {
    const d = dict[lang];
    const session = lang === "en" ? SESSION_EN : SESSION_ZH;
    it(`${lang}: no text says closing the tab clears the saved input and result`, () => {
      for (const [k, v] of flatEntries(d)) {
        expect(v, k).not.toMatch(/closing the tab clears/i);
        expect(v, k).not.toContain("关闭标签页即清除");
        expect(v, k).not.toContain("关闭标签页也会清除");
      }
    });
    it(`${lang}: faq.6.a, privacy.1 and faq.17.a end with the new session sentence`, () => {
      for (const id of ["faq.6.a", "privacy.1", "faq.17.a"]) expect(norm(d[id] as string).endsWith(norm(session)), id).toBe(true);
    });
    it(`${lang}: the autosave note (wz.autosave.note) is the new note`, () => {
      expect(norm(d["wz.autosave.note"] as string)).toBe(norm(NOTE[lang]));
    });
    it(`${lang}: the editor sentence exists and the old ed.memory text is gone`, () => {
      const vals = leafValues(d).map(norm);
      expect(vals.some((v) => v.includes(norm(EDITOR_SENTENCE[lang])))).toBe(true);
      expect(vals.some((v) => v.includes(norm(OLD_MEMORY[lang])))).toBe(false);
    });
  }
  it("faq.5.a (the key in page memory) is not given the 2 hours sentence", () => {
    expect(norm(dict.en["faq.5.a"] as string)).not.toContain("2 hours");
    expect(norm(dict.zh["faq.5.a"] as string)).not.toContain("2 小时");
  });
});

for (const lang of ["en", "zh"] as const) {
  const t = T[lang];

  describe(`criterion 3: result page (step 5), ${lang}`, () => {
    it("shows the autosave note with Clear all, and Delete all my data next to it", async () => {
      await toResult(lang);
      expect(norm(note().textContent ?? "")).toContain(norm(NOTE[lang]));
      expect(clearBtn(lang, note())).toBeTruthy();
      expect(delBtn(lang)).toBeTruthy();
      expect(dialog()).toBeNull();
    });
    it("Clear all clears every jd2cv. entry of the tab and the page at once, back to step 1, after the confirm", async () => {
      await toResult(lang);
      sessionStorage.setItem("jd2cv.other", "x");
      const opener = clearBtn(lang, note());
      opener.focus();
      fireEvent.click(opener);
      expect(sessionStorage.getItem(SLOT)).not.toBeNull(); // nothing happens before the confirm
      confirmClear(lang);
      expect(dialog()).toBeNull(); // no remembered key: no question
      expect(appKeys(sessionStorage)).toEqual([]);
      expect(currentStep()).toBe("1");
      expect(resumeBox(lang).value).toBe("");
      expect(screen.queryByTestId("tailor-result")).toBeNull();
    });
    it("Clear all with a remembered key asks; Keep keeps the key", async () => {
      setKey(FAKE_KEY, true);
      await toResult(lang, { key: null });
      fireEvent.click(clearBtn(lang, note()));
      confirmClear(lang, true);
      const d = dialog();
      expect(d).not.toBeNull();
      expect(norm(d?.textContent ?? "")).toContain(norm(t.keyAsk));
      expect(document.activeElement).toBe(within(d as HTMLElement).getByTestId("clear-key-keep"));
      expect(within(d as HTMLElement).getByTestId("clear-key-confirm").classList.contains("btn-danger")).toBe(true);
      fireEvent.click(within(d as HTMLElement).getByTestId("clear-key-keep"));
      expect(appKeys(sessionStorage)).toEqual([]);
      expect(isRemembered()).toBe(true);
      expect(localStorage.getItem(KEY_SLOT)).toBe(FAKE_KEY);
      expect(currentStep()).toBe("1");
    });
    it("Clear all, then 'Delete the key too' removes the remembered key", async () => {
      setKey(FAKE_KEY, true);
      await toResult(lang, { key: null });
      fireEvent.click(clearBtn(lang, note()));
      confirmClear(lang, true);
      fireEvent.click(within(dialog() as HTMLElement).getByTestId("clear-key-confirm"));
      expect(appKeys(sessionStorage)).toEqual([]);
      expect(appKeys(localStorage)).toEqual([]);
      expect(getKey()).toBe("");
    });
    it("Delete all my data opens the confirm dialog; Cancel changes nothing", async () => {
      setKey(FAKE_KEY, true);
      await toResult(lang, { key: null });
      const before = sessionStorage.getItem(SLOT);
      const opener = delBtn(lang);
      opener.focus();
      fireEvent.click(opener);
      const d = dialog() as HTMLElement;
      expect(within(d).getByTestId("delete-all-confirm").classList.contains("btn-danger")).toBe(true);
      expect(document.activeElement).toBe(within(d).getByTestId("delete-all-cancel"));
      const bs = within(d).getAllByRole("button");
      expect(bs[bs.length - 2]).toBe(within(d).getByTestId("delete-all-cancel"));
      fireEvent.click(within(d).getByTestId("delete-all-cancel"));
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(stepNo()).toBe(5);
      expect(getKey()).toBe(FAKE_KEY);
      expect(localStorage.getItem(KEY_SLOT)).toBe(FAKE_KEY);
      expect(sessionStorage.getItem(SLOT)).toBe(before);
    });
    it("Delete all my data, Confirm: key (memory and remembered copy) and every jd2cv. entry gone, back to step 1", async () => {
      setKey(FAKE_KEY, true);
      await toResult(lang, { key: null });
      sessionStorage.setItem("jd2cv.other", "x");
      fireEvent.click(delBtn(lang));
      fireEvent.click(within(dialog() as HTMLElement).getByTestId("delete-all-confirm"));
      expect(dialog()).toBeNull();
      expect(getKey()).toBe("");
      expect(isRemembered()).toBe(false);
      expect(appKeys(sessionStorage)).toEqual([]);
      expect(appKeys(localStorage)).toEqual([]);
      await waitFor(() => expect(currentStep()).toBe("1"));
      expect(resumeBox(lang).value).toBe("");
    });
    it("Delete all my data with a key held in memory only also removes it", async () => {
      await toResult(lang);
      expect(getKey()).toBe(FAKE_KEY);
      fireEvent.click(delBtn(lang));
      fireEvent.click(within(dialog() as HTMLElement).getByTestId("delete-all-confirm"));
      expect(getKey()).toBe("");
      expect(appKeys(sessionStorage)).toEqual([]);
    });
  });

  describe(`criterion 3: steps 1 and 4 keep their note and Clear all, ${lang}`, () => {
    it("step 1 and step 4 show the new note and a Clear all button", () => {
      for (const stop of [1, 4] as const) {
        resetStores();
        startFlow(lang, { stopAt: stop });
        expect(norm(note().textContent ?? "")).toContain(norm(NOTE[lang]));
        expect(clearBtn(lang, note())).toBeTruthy();
        cleanup();
      }
    });
  });

  describe(`criterion 4: compact key row, ${lang}`, () => {
    const row = () => screen.getByTestId("key-row");
    it("shows Delete all my data directly, without clicking Change", () => {
      startFlow(lang, { stopAt: 4 }); // a key in memory, not remembered: the compact row
      expect(within(row()).getByRole("button", { name: TXT[lang].change })).toBeTruthy();
      expect(delBtn(lang, row())).toBeTruthy();
      expect(dialog()).toBeNull();
    });
    it("it asks with the same confirm dialog; Cancel changes nothing", async () => {
      startFlow(lang, { stopAt: 4 });
      await waitFor(() => expect(sessionStorage.getItem(SLOT)).not.toBeNull(), { timeout: 3000 });
      const opener = delBtn(lang, row());
      opener.focus();
      fireEvent.click(opener);
      const d = dialog() as HTMLElement;
      expect(within(d).getByTestId("delete-all-confirm").classList.contains("btn-danger")).toBe(true);
      expect(document.activeElement).toBe(within(d).getByTestId("delete-all-cancel"));
      fireEvent.click(within(d).getByTestId("delete-all-cancel"));
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(getKey()).toBe(FAKE_KEY);
      expect(stepNo()).toBe(4);
    });
    it("Confirm does what the AI settings button does: key gone, every jd2cv. entry gone, back to step 1", async () => {
      startFlow(lang, { stopAt: 4 });
      await waitFor(() => expect(sessionStorage.getItem(SLOT)).not.toBeNull(), { timeout: 3000 });
      sessionStorage.setItem("jd2cv.other", "x");
      fireEvent.click(delBtn(lang, row()));
      fireEvent.click(within(dialog() as HTMLElement).getByTestId("delete-all-confirm"));
      expect(getKey()).toBe("");
      expect(appKeys(sessionStorage)).toEqual([]);
      expect(appKeys(localStorage)).toEqual([]);
      await waitFor(() => expect(currentStep()).toBe("1"));
      expect(resumeBox(lang).value).toBe("");
    });
  });

  describe(`criterion 5: editor opened from Edit result, ${lang}`, () => {
    it("the old 'Nothing is saved' note is gone; the autosave note and the editor sentence are shown", async () => {
      await toEditor(lang);
      const text = mainText();
      expect(text).not.toContain(norm(OLD_MEMORY[lang]));
      expect(text).toContain(norm(NOTE[lang]));
      expect(text).toContain(norm(EDITOR_SENTENCE[lang]));
    });
    it("has a Clear all button next to the autosave note that clears the tab's data and goes back to step 1, after the confirm", async () => {
      await toEditor(lang);
      sessionStorage.setItem("jd2cv.other", "x");
      fireEvent.click(clearBtn(lang));
      confirmClear(lang);
      expect(dialog()).toBeNull();
      expect(appKeys(sessionStorage)).toEqual([]);
      await waitFor(() => expect(screen.queryByTestId("resume-editor")).toBeNull());
      expect(currentStep()).toBe("1");
      expect(resumeBox(lang).value).toBe("");
    });
    it("Clear all with a remembered key asks the same question", async () => {
      setKey(FAKE_KEY, true);
      await generateResult(lang, emptyOutput(), { key: null, original: "Sam Sample", jd: "Any job" });
      fireEvent.click(within(main()).getByRole("button", { name: TXT[lang].editResult }));
      await waitFor(() => expect(screen.getByTestId("resume-editor")).toBeTruthy());
      fireEvent.click(clearBtn(lang));
      confirmClear(lang, true);
      const d = dialog();
      expect(d).not.toBeNull();
      expect(norm(d?.textContent ?? "")).toContain(norm(t.keyAsk));
      fireEvent.click(within(d as HTMLElement).getByTestId("clear-key-keep"));
      expect(isRemembered()).toBe(true);
    });
    it("the editor's own Clear still clears only the editor: the session and the result stay", async () => {
      await toEditor(lang);
      const before = sessionStorage.getItem(SLOT);
      fireEvent.click(within(screen.getByTestId("resume-editor")).getByRole("button", { name: t.edClear }));
      const ask = dialog() as HTMLElement; // the shell with the editor's confirm text, first focus on Cancel
      expect(ask).not.toBeNull();
      const btnsIn = within(ask).getAllByRole("button");
      expect(document.activeElement).toBe(btnsIn[btnsIn.length - 2]);
      expect((btnsIn[btnsIn.length - 1] as HTMLElement).classList.contains("btn-danger")).toBe(true);
      fireEvent.click(btnsIn[btnsIn.length - 1] as HTMLElement);
      expect(dialog()).toBeNull();
      expect(screen.getByTestId("resume-editor")).toBeTruthy();
      expect(sessionStorage.getItem(SLOT)).toBe(before);
      expect(getKey()).toBe(FAKE_KEY);
    });
  });
}
