// resume-sg#84 criteria 1 to 4, 6 and 9 at page level (en and zh): the texts, the clearing of a saved session when the
// key is set, the key removed in another tab (a dispatched StorageEvent), and the fence refusal. Synthetic keys only.
//
// Hooks: the messages are plain text inside <main> (role is free). The key field is the one labelled "Anthropic API key".
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { getKey, setKey } from "../../src/security/keyStore.ts";
import { LIKE, LONG_KEY, SHORT_KEY } from "../fixtures/key-like.ts";
import { seedSession } from "../fixtures/name-mask-r2.ts";
import { JD_EN, ORIGINAL_EN, apiOutput, emptyOutput } from "../fixtures/tailor-flow.ts";
import { deferredApi, generateBtn, main, norm, renderApp, resetStores, scriptedApi, startFlow, typeInto, TXT, withKey } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";
import { leafValues } from "./dict-helpers.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const en = pick(enMod, "en");
const zh = pick(zhMod, "zh");

const SLOT = "jd2cv.session";
const KEY_SLOT = "jd2cv.apiKey";
const LANGS = ["en", "zh"] as const;

const MSG = {
  en: {
    notSaved: "Not saved in this tab: the text contains something that looks like an API key (sk-ant-...). Remove it.",
    notSent: "Not sent: the text contains something that looks like an API key (sk-ant-...). Remove it and try again.",
    cleared: "The input saved in this tab contained your API key, so it was cleared.",
    otherTab: "Your API key was removed in another tab, so it was cleared here too.",
    fence: "Not sent: could not build a safe request for this text. Please try again.",
  },
  zh: {
    notSaved: "没有保存到这个标签页：内容里有看起来像 API key 的文字（sk-ant-...），请删掉。",
    notSent: "没有发送：内容里有看起来像 API key 的文字（sk-ant-...），请删掉后再试。",
    cleared: "这个标签页里保存的内容含有你的 API key，已经清除。",
    otherTab: "API key 已在另一个标签页里删除，这里也已清除。",
    fence: "没有发送：无法为这段文字生成安全的请求，请再试一次。",
  },
} as const;

const text = () => norm(main().textContent ?? "");
const has = (s: string) => text().includes(norm(s));
const wait3 = { timeout: 3000 };
const keyInput = (lang: L) => within(main()).getByLabelText(TXT[lang].keyLabel) as HTMLInputElement;
const storageEvent = (init: StorageEventInit) => act(() => void window.dispatchEvent(new StorageEvent("storage", init)));
const SESSION_BASE = {
  version: 1,
  options: { template: "classic", lang: "en", mode: "balanced", model: "claude-sonnet-5-5" },
};
const seedInput = (original: string, jd = JD_EN, step = 4) =>
  sessionStorage.setItem(SLOT, JSON.stringify({ ...SESSION_BASE, savedAt: Date.now(), original, jd, step }));

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

describe("criterion 9: the new strings exist in both dictionaries with the same texts", () => {
  it("every message of the issue is a value of its dictionary", () => {
    const enVals = leafValues(en).map((v) => norm(String(v)));
    const zhVals = leafValues(zh).map((v) => norm(String(v)));
    for (const k of ["notSaved", "notSent", "cleared", "otherTab", "fence"] as const) {
      expect(enVals, `en ${k}`).toContain(norm(MSG.en[k]));
      expect(zhVals, `zh ${k}`).toContain(norm(MSG.zh[k]));
    }
  });
});

for (const lang of LANGS) {
  const m = MSG[lang];

  describe(`criterion 1: the session is not saved, ${lang}`, () => {
    it("a key-like text in the resume: the message shows, nothing is stored; removing it saves again", async () => {
      startFlow(lang, { key: LONG_KEY, stopAt: 1, original: `${ORIGINAL_EN}\n${LIKE}` });
      await waitFor(() => expect(has(m.notSaved)).toBe(true), wait3);
      expect(sessionStorage.getItem(SLOT)).toBeNull();
      typeInto(within(main()).getByLabelText(TXT[lang].resume), ORIGINAL_EN);
      await waitFor(() => expect(sessionStorage.getItem(SLOT)).not.toBeNull(), wait3);
      expect(has(m.notSaved)).toBe(false);
    });
    it("the current key pasted into the job description (a substring) is not saved either", async () => {
      startFlow(lang, { key: LONG_KEY, stopAt: 2, jd: `${JD_EN} x${LONG_KEY}x` });
      await waitFor(() => expect(has(m.notSaved)).toBe(true), wait3);
      expect(sessionStorage.getItem(SLOT)).toBeNull();
    });
    it("a clean page shows no message", async () => {
      startFlow(lang, { key: LONG_KEY, stopAt: 2 });
      await waitFor(() => expect(sessionStorage.getItem(SLOT)).not.toBeNull(), wait3);
      for (const k of ["notSaved", "notSent", "cleared", "otherTab", "fence"] as const) expect(has(m[k]), k).toBe(false);
    });
  });

  describe(`criterion 2: nothing is sent, ${lang}`, () => {
    it("a key pasted into the resume: Generate sends nothing and shows the message", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { key: LONG_KEY, original: `${ORIGINAL_EN}\n${LIKE}` });
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(has(m.notSent)).toBe(true), wait3);
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("a key pasted into the job description: nothing is sent", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { key: LONG_KEY, jd: `${JD_EN} ${LIKE}` });
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(has(m.notSent)).toBe(true), wait3);
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("the current key as part of a longer string in the resume: nothing is sent", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { key: LONG_KEY, original: `${ORIGINAL_EN}\nabc${LONG_KEY}def` });
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(has(m.notSent)).toBe(true), wait3);
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("a key pasted into a name-table row: nothing leaves with the key", async () => {
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { key: LONG_KEY, original: `${ORIGINAL_EN}\nZed Sample ${LIKE}`, jd: JD_EN });
      const panel = screen.getByTestId("mask-panel");
      const open = within(panel).queryByRole("button", { name: lang === "zh" ? "设置 ▾" : "Set up ▾" });
      if (open) fireEvent.click(open);
      fireEvent.click(within(panel).getByRole("button", { name: lang === "zh" ? /添加一行/ : /Add a row/ }));
      const row = within(panel).getAllByTestId("mask-row")[0] as HTMLElement;
      typeInto(within(row).getByLabelText(lang === "zh" ? "原文里的写法" : "As written in the original"), LIKE);
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(api.fetch.mock.calls.length > 0 || has(m.notSent)).toBe(true), wait3);
      for (const c of api.calls) expect(JSON.stringify(c.body)).not.toContain(LIKE);
    });
    it("the match analysis: a key in the saved resume is not sent and the message shows", async () => {
      withKey(LONG_KEY);
      seedSession({ original: `${ORIGINAL_EN}\n${LIKE}`, jd: JD_EN });
      const api = deferredApi();
      renderApp(lang);
      const tab = within(main()).getAllByRole("tab").find((x) => (lang === "zh" ? /匹配分析/ : /Match analysis/).test(x.textContent ?? ""));
      fireEvent.click(tab as HTMLElement);
      fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: lang === "zh" ? /^生成匹配分析$/ : /^Generate match analysis$/ }));
      await waitFor(() => expect(has(m.notSent)).toBe(true), wait3);
      expect(api.fetch).not.toHaveBeenCalled();
    });
  });

  describe(`criterion 3: setting or changing the key, ${lang}`, () => {
    it("a key of 20 or more characters that the saved session holds: the session is removed and the page says why", async () => {
      seedInput(`${ORIGINAL_EN}\nnotes ${LONG_KEY} end`);
      renderApp(lang);
      typeInto(keyInput(lang), LONG_KEY);
      await waitFor(() => expect(has(m.cleared)).toBe(true), wait3);
      expect(sessionStorage.getItem(SLOT)).toBeNull();
    });
    it("a session without the key is left alone", async () => {
      seedInput(ORIGINAL_EN);
      renderApp(lang);
      typeInto(keyInput(lang), LONG_KEY);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(has(m.cleared)).toBe(false);
      expect(sessionStorage.getItem(SLOT)).not.toBeNull();
      expect(sessionStorage.getItem(SLOT)).not.toContain(LONG_KEY);
    });
    it("a key shorter than 20 characters does not clear a session that holds it inside a longer string", async () => {
      seedInput(`${ORIGINAL_EN}\nref ${SHORT_KEY}-more`);
      renderApp(lang);
      typeInto(keyInput(lang), SHORT_KEY);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(has(m.cleared)).toBe(false);
      expect(sessionStorage.getItem(SLOT)).not.toBeNull();
    });
    it("an empty key never clears anything", async () => {
      seedInput(ORIGINAL_EN);
      renderApp(lang);
      typeInto(keyInput(lang), LONG_KEY);
      typeInto(keyInput(lang), "");
      expect(has(m.cleared)).toBe(false);
      expect(sessionStorage.getItem(SLOT)).not.toBeNull();
    });
    it("a key read back as the remembered key is checked on load", async () => {
      localStorage.setItem(KEY_SLOT, LONG_KEY);
      seedInput(`${ORIGINAL_EN}\nnotes ${LONG_KEY} end`);
      renderApp(lang);
      await waitFor(() => expect(has(m.cleared)).toBe(true), wait3);
      expect(sessionStorage.getItem(SLOT)).toBeNull();
    });
  });

  describe(`criterion 4: the key removed in another tab, ${lang}`, () => {
    const withRemembered = () => {
      setKey(LONG_KEY, true);
      return startFlow(lang, { key: LONG_KEY });
    };
    it("key jd2cv.apiKey with newValue null: the key is cleared at once and the page says so", async () => {
      withRemembered();
      localStorage.removeItem(KEY_SLOT);
      storageEvent({ key: KEY_SLOT, newValue: null, oldValue: LONG_KEY });
      await waitFor(() => expect(has(m.otherTab)).toBe(true));
      expect(getKey()).toBe("");
      expect(keyInput(lang).value).toBe("");
    });
    it("key null (localStorage.clear in the other tab): the same", async () => {
      withRemembered();
      localStorage.clear();
      storageEvent({ key: null });
      await waitFor(() => expect(has(m.otherTab)).toBe(true));
      expect(getKey()).toBe("");
    });
    it("other storage events change nothing", async () => {
      withRemembered();
      storageEvent({ key: "jd2cv.other", newValue: null });
      storageEvent({ key: "something-else", newValue: null });
      storageEvent({ key: KEY_SLOT, newValue: `${LONG_KEY}-changed`, oldValue: LONG_KEY });
      await act(async () => {
        await Promise.resolve();
      });
      expect(has(m.otherTab)).toBe(false);
      expect(getKey()).toBe(LONG_KEY);
    });
    it("a running tailoring request is aborted, as Cancel does, and the abort shows no error", async () => {
      const api = deferredApi();
      withRemembered();
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      expect((api.calls[0]?.init.signal as AbortSignal).aborted).toBe(false);
      localStorage.removeItem(KEY_SLOT);
      storageEvent({ key: KEY_SLOT, newValue: null });
      await waitFor(() => expect((api.calls[0]?.init.signal as AbortSignal).aborted).toBe(true));
      await waitFor(() => expect(has(m.otherTab)).toBe(true));
      expect(screen.queryByTestId("tailor-progress")).toBeNull();
      expect(getKey()).toBe("");
      expect(main().querySelector("[role=alert]")?.textContent ?? "").not.toMatch(/could not|无法|unreadable|无法读取/i);
    });
    it("a running match analysis is aborted", async () => {
      withKey(LONG_KEY);
      seedSession();
      const api = deferredApi();
      renderApp(lang);
      const tab = within(main()).getAllByRole("tab").find((x) => (lang === "zh" ? /匹配分析/ : /Match analysis/).test(x.textContent ?? ""));
      fireEvent.click(tab as HTMLElement);
      fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: lang === "zh" ? /^生成匹配分析$/ : /^Generate match analysis$/ }));
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      localStorage.removeItem(KEY_SLOT);
      storageEvent({ key: KEY_SLOT, newValue: null });
      await waitFor(() => expect((api.calls[0]?.init.signal as AbortSignal).aborted).toBe(true));
      await waitFor(() => expect(has(m.otherTab)).toBe(true));
      expect(getKey()).toBe("");
    });
  });

  describe(`criterion 6: a fence that cannot be built, ${lang}`, () => {
    it("every draw occurs in the text: nothing is sent and the plain message shows", async () => {
      const hex = "ab".repeat(16);
      vi.spyOn(crypto, "getRandomValues").mockImplementation(((a: Uint8Array) => {
        a.set(Uint8Array.from((hex.match(/../g) ?? []).map((h) => parseInt(h, 16))));
        return a;
      }) as never);
      const api = scriptedApi([() => apiOutput(emptyOutput())]);
      startFlow(lang, { original: `${ORIGINAL_EN}\n${hex}` });
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(has(m.fence)).toBe(true), wait3);
      expect(api.fetch).not.toHaveBeenCalled();
      expect(text()).not.toContain(hex);
    });
  });
}

