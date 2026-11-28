// resume-sg#49 (name-mask, brief v7.1 sections 1, 3 to 5): step 4 panel, summary line, the "what the AI will receive" modal,
// the flow with a fake fetch, section 4 on the result, and session / clear handling. Fictional names, fake key.
//
// Test hooks the builder must provide (the issue names the texts, not the hooks); all on the Start route, step 4, inside <main>:
//  - data-testid="mask-panel": the whole privacy block. Collapsed: the collapsed line and a button "设置 ▾" / "Set up ▾".
//    Expanded: the intro, data-testid="mask-table", a button "收起 ▴" / "Hide ▴", the note, "＋ 添加一行" / "＋ Add a row",
//    "查看 AI 会收到的内容" / "See what the AI will receive", and the counter "N / 20 行" / "N / 20 rows".
//  - data-testid="mask-row" per row, in row order. Inside a row: a <select> named "类型" / "Type" whose options read
//    人名 公司 学校 其他 / Person Company School Other (option values person, company, school, other); a text input labelled
//    "原文里的写法" / "As written in the original" (the label starts with these words); a text input labelled
//    "简历里显示为（可选）" / "Show in the resume as (optional)"; data-testid="mask-token" (the token text);
//    data-testid="mask-count" (the count line; data-warn="true" when the name is found nowhere); a remove button
//    whose accessible name is "删除这一行" / "Remove this row".
//  - data-testid="mask-row-error": the plain refusal of a row (21st row, length, duplicate); text in the UI language.
//  - the modal: role="dialog" containing data-testid="mask-sent" (the masked resume then the masked JD as text nodes; every
//    token in an element with attribute data-token) and a close button "关闭" / "Close".
//  - data-testid="step4-summary" gets a [data-row="mask"] row (only when there are rows) with a button "修改" / "Edit".
//  - data-testid="mask-input-error": the plain message when the resume or JD already holds a token-like string (no request is made).
//  - section 4: the amber finding card ([data-finding-id], inside data-testid="finding-group-notfound") reads
//    "名称由 AI 改写为 {name}，请核对" / "The AI wrote this name as {name}; please check" with a button
//    "加入名称表" / "Add to the name table"; the button returns to step 4 with the table open and a new row whose
//    "show as" input holds {name}.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAKE_KEY, ORIGINAL_ZH, apiOutput, emptyOutput } from "../fixtures/tailor-flow.ts";
import {
  COMPANY, COMPANY_SHOW, JD, MASKED_JD, MASKED_ORIGINAL, ORIGINAL, PERSON, SCHOOL, WRITTEN, maskedOutput, withSummary,
} from "../fixtures/name-mask.ts";
import {
  TXT, activate, backBtn, control, generateBtn, goNext, main, mainText, norm, renderApp, resetStores, resultView, resumeBox, scriptedApi,
  startFlow, withKey,
} from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const LANGS = ["en", "zh"] as const;
const SLOT = "jd2cv.session";
const squash = (s: string) => s.replace(/\s+/g, "");
const T = {
  en: {
    collapsed: "Privacy: replace names · optional · swaps company, school and person names for tokens before anything goes to the AI",
    setup: /^Set up ▾$/, hide: /^Hide ▴$/,
    intro: "Names listed here are replaced with tokens before anything is sent to the AI, so it never sees them, and are put back when the result comes in. Use it for company names, school names, your own name.",
    note: "Note: the AI only sees the token, so it cannot use what it knows about the company or school. Replace only the names you mind sharing. Everything not in this table, including phone and email, is sent as it is.",
    add: /Add a row$/, see: /See what the AI will receive/, close: /^Close$/, edit: /^Edit$/,
    typeName: /^Type$/, written: /^As written in the original/, showAs: /^Show in the resume as/, remove: /^Remove this row$/,
    types: ["Person", "Company", "School", "Other"],
    counter: (n: number) => `${n} / 20 rows`,
    resume: (n: number) => `Resume ${n}`, jd: (n: number) => `Job description ${n}`, both: (a: number, b: number) => `Resume ${a} · Job description ${b}`,
    notFound: "Not found, check the spelling",
    summary: (n: number, m: number) => `Privacy ${n} names replaced (${m} places) Edit`,
    wrote: (n: string) => `The AI wrote this name as ${n}; please check`, addTable: /Add to the name table/,
    unreadable: "The AI returned something we could not read. Your input is still here.",
    clear: /^Clear all$/,
  },
  zh: {
    collapsed: "隐私保护：替换名字 · 可选 · 发给 AI 前把公司名、学校名、姓名换成代号",
    setup: /^设置 ▾$/, hide: /^收起 ▴$/,
    intro: "写在这里的名字，发给 AI 之前会换成代号，AI 看不到原文；结果回来后自动换回。适合公司名、学校名、你的姓名等。",
    note: "注意：AI 只看到代号，不知道是哪家公司或学校，改写时就用不上它的规模和行业。只替换你介意的名字就好。没写进表里的内容（包括电话和邮箱）会照原样发给 AI。",
    add: /添加一行$/, see: /查看 AI 会收到的内容/, close: /^关闭$/, edit: /^修改$/,
    typeName: /^类型$/, written: /^原文里的写法/, showAs: /^简历里显示为/, remove: /^删除这一行$/,
    types: ["人名", "公司", "学校", "其他"],
    counter: (n: number) => `${n} / 20 行`,
    resume: (n: number) => `简历 ${n} 处`, jd: (n: number) => `职位描述 ${n} 处`, both: (a: number, b: number) => `简历 ${a} 处 · 职位描述 ${b} 处`,
    notFound: "未找到，请检查写法",
    summary: (n: number, m: number) => `隐私保护 替换 ${n} 个名字（共 ${m} 处） 修改`,
    wrote: (n: string) => `名称由 AI 改写为 ${n}，请核对`, addTable: /加入名称表/,
    unreadable: "AI 返回的内容无法识别，你的输入都还在。",
    clear: /^清除全部$/,
  },
} as const;

const click = (el: HTMLElement) => fireEvent.click(el);
const panel = () => screen.getByTestId("mask-panel");
const rows = () => screen.queryAllByTestId("mask-row");
const isOpen = () => screen.queryByTestId("mask-table") !== null;
const openPanel = (lang: L) => {
  if (!isOpen()) click(within(panel()).getByRole("button", { name: T[lang].setup }));
};
type Type = "person" | "company" | "school" | "other";
const rowInputs = (lang: L, r: HTMLElement) => ({
  type: within(r).getByRole("combobox", { name: T[lang].typeName }) as HTMLSelectElement,
  written: within(r).getByLabelText(T[lang].written) as HTMLInputElement,
  showAs: within(r).getByLabelText(T[lang].showAs) as HTMLInputElement,
});
function addRow(lang: L, type: Type, written: string, showAs?: string) {
  openPanel(lang);
  click(within(panel()).getByRole("button", { name: T[lang].add }));
  const r = rows()[rows().length - 1] as HTMLElement;
  const f = rowInputs(lang, r);
  fireEvent.change(f.type, { target: { value: type } });
  fireEvent.change(f.written, { target: { value: written } });
  if (showAs !== undefined) fireEvent.change(f.showAs, { target: { value: showAs } });
  return r;
}
const addThree = (lang: L) => {
  addRow(lang, "person", PERSON);
  addRow(lang, "company", COMPANY, COMPANY_SHOW);
  addRow(lang, "school", SCHOOL);
};
const currentStep = () => document.querySelector('[data-testid="wizard-progress"] [data-state="current"]')?.getAttribute("data-step");
const walkToStep4 = (lang: L) => {
  for (let i = 0; i < 4 && currentStep() !== "4"; i++) goNext();
  void lang;
};
const bodies = (api: ReturnType<typeof scriptedApi>) => api.calls.map((c) => JSON.stringify(c.body));
const dlg = () => (screen.queryByRole("dialog") ?? screen.queryByRole("alertdialog")) as HTMLElement | null;
const notWritten = (s: string) => {
  for (const w of WRITTEN) expect(s).not.toContain(w);
};

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

for (const lang of LANGS) {
  const t = T[lang];

  describe(`criterion 1: the collapsed line and the expanded panel, ${lang}`, () => {
    it("step 4 starts collapsed: the one-line text and the Set up button, no table", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      expect(squash(panel().textContent ?? "")).toContain(squash(t.collapsed));
      expect(within(panel()).getByRole("button", { name: t.setup })).toBeTruthy();
      expect(isOpen()).toBe(false);
      expect(squash(mainText())).not.toContain(squash(t.intro));
    });
    it("expanded: intro, table, note (exact texts) and the Hide button; Hide collapses again", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      openPanel(lang);
      expect(isOpen()).toBe(true);
      const text = squash(panel().textContent ?? "");
      expect(text).toContain(squash(t.intro));
      expect(text).toContain(squash(t.note));
      expect(within(panel()).getByRole("button", { name: t.add })).toBeTruthy();
      expect(within(panel()).getByRole("button", { name: t.see })).toBeTruthy();
      click(within(panel()).getByRole("button", { name: t.hide }));
      expect(isOpen()).toBe(false);
      expect(within(panel()).getByRole("button", { name: t.setup })).toBeTruthy();
    });
    it("the panel is optional: with no rows Generate works and the next step does not wait for it", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      expect(generateBtn(lang).disabled).toBe(false);
    });
  });

  describe(`criterion 2: rows, ${lang}`, () => {
    it("a row has the type, the two inputs, the token, the count line and a remove button; the counter reads N / 20", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addThree(lang);
      expect(rows()).toHaveLength(3);
      const f = rowInputs(lang, rows()[1] as HTMLElement);
      expect(Array.from(f.type.options).map((o) => o.textContent)).toEqual(t.types);
      expect(f.type.value).toBe("company");
      expect(f.written.value).toBe(COMPANY);
      expect(f.showAs.value).toBe(COMPANY_SHOW);
      const tokens = rows().map((r) => within(r).getByTestId("mask-token").textContent);
      expect(tokens).toEqual(["[[PERSON_1]]", "[[COMPANY_1]]", "[[SCHOOL_1]]"]);
      expect(within(rows()[0] as HTMLElement).getByRole("button", { name: t.remove })).toBeTruthy();
      expect(squash(panel().textContent ?? "")).toContain(squash(t.counter(3)));
    });
    it("count lines: resume only, resume and JD, and 3 / 2 places", () => {
      startFlow(lang, { original: `${ORIGINAL}\nZeta Zeta Zeta`, jd: `${JD}\nZeta, Zeta` });
      addRow(lang, "person", PERSON);
      addRow(lang, "company", COMPANY);
      addRow(lang, "other", "Zeta");
      const counts = rows().map((r) => norm(within(r).getByTestId("mask-count").textContent ?? ""));
      expect(counts[0]).toBe(t.resume(1));
      expect(counts[1]).toBe(t.both(1, 1));
      expect(counts[2]).toBe(t.both(3, 2));
    });
    it("a JD-only count and a resume-only count of 3", () => {
      startFlow(lang, { original: "Zeta one, Zeta two, Zeta three.", jd: "Wanted: Kafka, Lark team" });
      addRow(lang, "other", "Zeta");
      addRow(lang, "other", "Lark");
      const counts = rows().map((r) => norm(within(r).getByTestId("mask-count").textContent ?? ""));
      expect(counts).toEqual([t.resume(3), t.jd(1)]);
    });
    it("a name found nowhere shows the amber hint, is not an error and does not block Generate", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      const r = addRow(lang, "school", "Nowhere School");
      const c = within(r).getByTestId("mask-count");
      expect(norm(c.textContent ?? "")).toContain(t.notFound);
      expect(c.getAttribute("data-warn")).toBe("true");
      expect(screen.queryByTestId("mask-row-error")).toBeNull();
      expect(generateBtn(lang).disabled).toBe(false);
    });
    it("remove (✕) deletes the row and renumbers the tokens", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addRow(lang, "company", "Zeta Co");
      addRow(lang, "company", COMPANY);
      click(within(rows()[0] as HTMLElement).getByRole("button", { name: t.remove }));
      expect(rows()).toHaveLength(1);
      expect(within(rows()[0] as HTMLElement).getByTestId("mask-token").textContent).toBe("[[COMPANY_1]]");
    });
    it("the 21st row is refused with a plain message", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      for (let i = 0; i < 20; i++) addRow(lang, "other", `Project Name ${String.fromCharCode(97 + i)}x`);
      expect(squash(panel().textContent ?? "")).toContain(squash(t.counter(20)));
      const add = within(panel()).getByRole("button", { name: t.add }) as HTMLButtonElement;
      click(add);
      expect(rows()).toHaveLength(20);
      expect(add.disabled || screen.queryByTestId("mask-row-error") !== null).toBe(true);
    });
    it("a 1-character name and a duplicate (any case) are refused with a plain message", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addRow(lang, "company", "A");
      expect(norm(screen.getByTestId("mask-row-error").textContent ?? "").length).toBeGreaterThan(5);
      cleanup();
      resetStores();
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addRow(lang, "company", COMPANY);
      expect(screen.queryByTestId("mask-row-error")).toBeNull();
      addRow(lang, "school", COMPANY.toUpperCase());
      expect(norm(screen.getByTestId("mask-row-error").textContent ?? "").length).toBeGreaterThan(5);
    });
  });

  describe(`criterion 3: the summary line, ${lang}`, () => {
    it("none without rows; with rows: N names replaced (M places) and Edit opens the table", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      const sum = () => screen.getByTestId("step4-summary");
      expect(sum().querySelector("[data-row=mask]")).toBeNull();
      addThree(lang);
      addRow(lang, "school", "Nowhere School");
      click(within(panel()).getByRole("button", { name: t.hide }));
      const row = sum().querySelector<HTMLElement>("[data-row=mask]") as HTMLElement;
      expect(row).toBeTruthy();
      // 3 names found; places: person 1, company 2 (resume 1 + JD 1), school 1 = 4; the not-found row counts for nothing
      expect(squash(row.textContent ?? "")).toBe(squash(t.summary(3, 4)));
      click(within(row).getByRole("button", { name: t.edit }));
      expect(isOpen()).toBe(true);
    });
  });

  describe(`criterion 4 and test 9: the modal equals what the fake fetch receives, ${lang}`, () => {
    it("shows the masked resume and JD as text, tokens highlighted, markup inert", async () => {
      const original = `${ORIGINAL}\n<img src=x onerror=alert(1)>`;
      const api = scriptedApi([() => apiOutput(maskedOutput())]);
      startFlow(lang, { original, jd: JD });
      addThree(lang);
      click(within(panel()).getByRole("button", { name: t.see }));
      const d = dlg() as HTMLElement;
      expect(d).not.toBeNull();
      const sent = within(d).getByTestId("mask-sent");
      const shown = sent.textContent ?? "";
      expect(shown).toContain("<img src=x onerror=alert(1)>");
      expect(sent.querySelector("img")).toBeNull();
      expect(d.querySelector("img, script")).toBeNull();
      notWritten(shown);
      const hits = Array.from(sent.querySelectorAll("[data-token]")).map((e) => e.textContent);
      expect(hits).toEqual(expect.arrayContaining(["[[PERSON_1]]", "[[COMPANY_1]]", "[[SCHOOL_1]]"]));
      expect(squash(shown)).toContain(squash(MASKED_ORIGINAL + "\n<img src=x onerror=alert(1)>"));
      expect(squash(shown)).toContain(squash(MASKED_JD));
      click(within(d).getByRole("button", { name: t.close }));
      expect(dlg()).toBeNull();
      // generate and compare with the request body
      click(generateBtn(lang));
      await resultView();
      const user = api.calls[0]?.body.messages[0]?.content ?? "";
      expect(user).toContain(`${MASKED_ORIGINAL}\n<img src=x onerror=alert(1)>`);
      expect(user).toContain(MASKED_JD);
    });
  });

  describe(`test 1, 2 and 3: the flow, ${lang}`, () => {
    it("every request body is free of the written names; the result shows the restored names and no token", async () => {
      const api = scriptedApi([() => apiOutput(maskedOutput())]);
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addThree(lang);
      click(generateBtn(lang));
      await resultView();
      for (const b of bodies(api)) notWritten(b);
      const text = document.body.textContent ?? "";
      expect(text).toContain(PERSON);
      expect(text).toContain(COMPANY_SHOW);
      expect(text).not.toMatch(/\[\[|COMPANY_1|PERSON_1|SCHOOL_1/);
    });
    it("a near miss twice: the plain error, exactly two requests, nothing rendered with a token", async () => {
      const api = scriptedApi([() => apiOutput(withSummary("[[COMPANY 1]]"))]);
      startFlow(lang, { original: ORIGINAL, jd: JD });
      addThree(lang);
      click(generateBtn(lang));
      await waitFor(() => expect(mainText()).toContain(norm(t.unreadable)), { timeout: 4000 });
      expect(api.fetch).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId("tailor-result")).toBeNull();
      expect(document.body.textContent ?? "").not.toMatch(/\[\[|COMPANY 1/);
    });
    it("a resume that already holds a token pattern is refused before sending, with a plain message", async () => {
      const api = scriptedApi([() => apiOutput(maskedOutput())]);
      startFlow(lang, { original: `${ORIGINAL}\n[[COMPANY_1]]`, jd: JD });
      addThree(lang);
      click(generateBtn(lang));
      await waitFor(() => expect(screen.getByTestId("mask-input-error")).toBeTruthy());
      expect(norm(screen.getByTestId("mask-input-error").textContent ?? "").length).toBeGreaterThan(10);
      expect(api.fetch).not.toHaveBeenCalled();
      expect(screen.queryByTestId("tailor-progress")).toBeNull();
    });
  });

  describe(`criterion 17: the consent line, ${lang}`, () => {
    it("the AI consent line of step 4 is unchanged by the rows", () => {
      startFlow(lang, { original: ORIGINAL, jd: JD });
      const line = () => norm(main().querySelector(".consent-line")?.textContent ?? "");
      const before = line();
      expect(before.length).toBeGreaterThan(5);
      addThree(lang);
      expect(line()).toBe(before);
      expect(main().querySelector(".consent-line a")?.getAttribute("href")).toBe("#/disclaimer");
    });
  });

  describe(`criterion 16 (UI): the amber name line, ${lang}`, () => {
    const zhEnOut = () => {
      const o = emptyOutput();
      o.resume.experience = [
        {
          id: "e1", company: "Xinghe Demo Technology Co., Ltd.", title: "Engineer", location: "", start: "2020", end: "2021",
          source: "王小雨 · 求职意向：运营", bullets: [],
        },
      ];
      return o;
    };
    it("zh original, en output: one amber card in the not-found group with the action; it prefills a row", async () => {
      scriptedApi([() => apiOutput(zhEnOut())]);
      startFlow(lang, { original: ORIGINAL_ZH, stopAt: 3 });
      activate(control("English"));
      goNext();
      click(generateBtn(lang));
      await resultView();
      const group = screen.getByTestId("finding-group-notfound");
      const name = "Xinghe Demo Technology Co., Ltd.";
      const cards = Array.from(group.querySelectorAll<HTMLElement>("[data-finding-id]")).filter((c) => norm(c.textContent ?? "").includes(t.wrote(name)));
      expect(cards).toHaveLength(1);
      click(within(cards[0] as HTMLElement).getByRole("button", { name: t.addTable }));
      await waitFor(() => expect(isOpen()).toBe(true));
      const last = rows()[rows().length - 1] as HTMLElement;
      expect(rowInputs(lang, last).showAs.value).toBe(name);
    });
  });
}

describe("section 5: session autosave and Clear all", () => {
  const lang: L = "en";
  const raw = () => sessionStorage.getItem(SLOT) ?? "";
  const savedWithRows = () => waitFor(() => expect(raw()).toContain(COMPANY), { timeout: 3000 });

  it("rows are kept in the session, never the key; a reload brings them back", async () => {
    startFlow(lang, { original: ORIGINAL, jd: JD });
    addThree(lang);
    await savedWithRows();
    expect(raw()).toContain(COMPANY_SHOW);
    expect(raw()).not.toContain(FAKE_KEY);
    expect(raw()).not.toContain("sk-ant");
    const kept = raw();
    cleanup();
    sessionStorage.clear();
    sessionStorage.setItem(SLOT, kept);
    renderApp(lang);
    walkToStep4(lang);
    openPanel(lang);
    expect(rows()).toHaveLength(3);
    const f = rowInputs(lang, rows()[1] as HTMLElement);
    expect(f.written.value).toBe(COMPANY);
    expect(f.showAs.value).toBe(COMPANY_SHOW);
    expect(f.type.value).toBe("company");
  });
  it("rows stay in memory across steps", () => {
    startFlow(lang, { original: ORIGINAL, jd: JD });
    addThree(lang);
    fireEvent.click(backBtn(lang));
    goNext();
    openPanel(lang);
    expect(rows()).toHaveLength(3);
  });
  it("Clear all removes the rows from the session and from memory", async () => {
    startFlow(lang, { original: ORIGINAL, jd: JD });
    addThree(lang);
    await savedWithRows();
    fireEvent.click(within(main()).getByRole("button", { name: T[lang].clear }));
    await waitFor(() => expect(currentStep()).toBe("1"));
    for (const w of WRITTEN) expect(raw()).not.toContain(w);
    fireEvent.change(resumeBox(lang), { target: { value: ORIGINAL } });
    goNext();
    fireEvent.change(within(main()).getByLabelText(TXT[lang].jd), { target: { value: JD } });
    goNext();
    goNext();
    expect(rows()).toHaveLength(0);
    expect(screen.queryByTestId("mask-table")).toBeNull();
  });
  it("Delete all my data removes the rows too (memory and session)", async () => {
    withKey();
    startFlow(lang, { original: ORIGINAL, jd: JD, key: null });
    addThree(lang);
    await savedWithRows();
    fireEvent.click(within(screen.getByTestId("key-row")).getByRole("button", { name: TXT[lang].change }));
    const region = within(screen.getByRole("region", { name: "AI settings" }));
    fireEvent.click(region.getByRole("button", { name: /^Delete all my data$/ }));
    const d = (screen.queryByRole("alertdialog") ?? screen.getByRole("dialog")) as HTMLElement;
    fireEvent.click(within(d).getByTestId("delete-all-confirm"));
    await waitFor(() => expect(currentStep()).toBe("1"));
    for (const w of WRITTEN) expect(raw()).not.toContain(w);
    for (const k of Object.keys(sessionStorage)) for (const w of WRITTEN) expect(sessionStorage.getItem(k) ?? "").not.toContain(w);
    fireEvent.change(resumeBox(lang), { target: { value: ORIGINAL } });
    goNext();
    fireEvent.change(within(main()).getByLabelText(TXT[lang].jd), { target: { value: JD } });
    goNext();
    goNext();
    expect(rows()).toHaveLength(0);
  });
  it("nothing about the rows is written to localStorage", async () => {
    startFlow(lang, { original: ORIGINAL, jd: JD });
    addThree(lang);
    await savedWithRows();
    for (const k of Object.keys(localStorage)) for (const w of WRITTEN) expect(localStorage.getItem(k) ?? "").not.toContain(w);
  });
});
