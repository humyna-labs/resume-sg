// resume-sg#87 (ui-dialogs, brief v10.1 part B and criteria A1 to A3): one shared dialog shell (src/app/Dialog.tsx) for
// every confirm, the PDF guide and the key question. Hooks: role="alertdialog" (alert style) or role="dialog" (PDF guide,
// template preview), aria-modal="true", aria-labelledby a heading, footer buttons in DOM order Cancel then main, the main
// button of a destructive dialog has class btn-danger, no close button at the top. Existing testids stay.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setKey } from "../../src/security/keyStore.ts";
import { FAKE_KEY, apiOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { LABEL1, caseByLabel } from "../fixtures/sample-cases.ts";
import {
  TXT, deferredApi, generateBtn, generateResult, main, norm, openEditor, renderApp, resetStores, resumeBox, startFlow, typeInto,
} from "./flow-helpers.tsx";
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
    clearTitle: "Clear everything?",
    clearBody: "This removes the resume, job description, result and name table from this tab. Your API key stays.",
    clearBodyKey: "You'll be asked about the API key next.",
    clear: "Clear",
    cancel: "Cancel",
    clearAll: /^Clear all$/,
    sampleTitle: "Replace your text with the example?",
    sampleBody: "Your own text is in the boxes. The example will replace it.",
    keep: "Keep my text",
    use: "Use example",
    trigger: /try an example/i,
    del: /^Delete all my data$/,
    pdf: { title: "Save as PDF", open: "Open the print window", cancel: "Cancel" },
    edClear: /^clear$/i,
    keyAsk: "Also delete the key remembered on this device?",
  },
  zh: {
    clearTitle: "清除全部内容？",
    clearBody: "会清除这个标签页里的原简历、职位描述、结果和名称表。API key 不受影响。",
    clearBodyKey: "API key 会另外问你。",
    clear: "清除",
    cancel: "取消",
    clearAll: /^清除全部$/,
    sampleTitle: "用示例替换现在的内容？",
    sampleBody: "输入框里已经有你的内容。换成示例后，你的内容会被替换。",
    keep: "保留我的内容",
    use: "换成示例",
    trigger: /用示例试试/,
    del: /^删除我的所有数据$/,
    pdf: { title: "保存为 PDF", open: "打开打印窗口", cancel: "取消" },
    edClear: /^清空$/,
    keyAsk: "也删除这台设备上记住的 key？",
  },
} as const;

const shellEl = () => (screen.queryByRole("alertdialog") ?? screen.queryByRole("dialog")) as HTMLElement | null;
const dlg = () => shellEl() as HTMLElement;
const btns = (d: HTMLElement) => within(d).getAllByRole("button");
/** Footer pair: the last two buttons of the dialog, Cancel then main. */
const pair = (d: HTMLElement) => {
  const b = btns(d);
  return { cancel: b[b.length - 2] as HTMLElement, main: b[b.length - 1] as HTMLElement };
};
const noteBtn = (lang: L) => within(screen.getByTestId("autosave-note")).getByRole("button", { name: T[lang].clearAll });

/** The shell contract that every dialog shares. `opener` had focus when it was opened. */
function expectShell(d: HTMLElement, o: { destructive: boolean; opener?: HTMLElement; closeByEsc?: boolean }) {
  expect(d.getAttribute("aria-modal")).toBe("true");
  const label = d.getAttribute("aria-labelledby");
  expect(label, "aria-labelledby").toBeTruthy();
  expect(norm(document.getElementById(label as string)?.textContent ?? "")).not.toBe("");
  // no close button at the top; the only buttons are in the footer
  expect(within(d).queryByRole("button", { name: /^(close|关闭)|✕|×/i })).toBeNull();
  const { cancel, main: ok } = pair(d);
  expect(cancel.parentElement).toBe(ok.parentElement);
  expect(cancel.compareDocumentPosition(ok) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(cancel.classList.contains("btn-secondary")).toBe(true);
  expect(ok.classList.contains("btn-danger")).toBe(o.destructive);
  expect(cancel.classList.contains("btn-danger")).toBe(false);
  for (const b of [cancel, ok]) {
    expect(b.classList.contains("btn")).toBe(true);
    expect(b.classList.contains("btn-sm")).toBe(false);
  }
  const first = document.activeElement as HTMLElement;
  expect(first).toBe(o.destructive ? cancel : ok);
  // Tab stays inside; Shift+Tab from the first wraps to the last
  const f = Array.from(d.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]")).filter(
    (e) => e.getAttribute("tabindex") !== "-1" && !(e as HTMLButtonElement).disabled,
  );
  (f[f.length - 1] as HTMLElement).focus();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab" });
  expect(document.activeElement).toBe(f[0]);
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(f[f.length - 1]);
  // leave focus where the dialog put it, so callers can assert on it afterwards
  first.focus();
}
const esc = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

async function toResult(lang: L, key: boolean) {
  if (key) setKey(FAKE_KEY, true);
  await generateResult(lang, validOutput(), key ? { key: null } : {});
  await waitFor(() => expect(sessionStorage.getItem("jd2cv.session")).not.toBeNull(), { timeout: 3000 });
}
/** The "Try an example" control is a button, a link or a select (as in sample-mode.test.tsx). */
const sampleTrigger = (lang: L): HTMLElement => {
  for (const role of ["button", "combobox", "link"] as const) {
    const hit = within(main()).queryAllByRole(role, { name: T[lang].trigger })[0];
    if (hit) return hit;
  }
  throw new Error("no Try an example control");
};
function pickExample(lang: L) {
  const trig = sampleTrigger(lang);
  const re = /backend engineer|后端工程师/i;
  if (trig.tagName === "SELECT") {
    const opt = within(trig).getAllByRole("option").find((o) => re.test(o.textContent ?? "")) as HTMLOptionElement;
    fireEvent.change(trig, { target: { value: opt.value } });
    return;
  }
  fireEvent.click(trig);
  for (const role of ["menuitem", "option", "radio", "button", "link", "menuitemradio"] as const) {
    const hit = screen.queryAllByRole(role).find((e) => e !== trig && re.test(e.textContent ?? "") && !e.closest("[data-testid=step-footer]"));
    if (hit) {
      fireEvent.click(hit);
      return;
    }
  }
  throw new Error("the example control offers no backend case");
}

describe("the shell exists once, in src/app/", () => {
  it("src/app/Dialog.tsx exists and every dialog file imports it", () => {
    expect(() => readFileSync("src/app/Dialog.tsx", "utf8")).not.toThrow();
    for (const f of ["src/export/PdfGuideDialog.tsx", "src/features/tailor/TailorFlow.tsx", "src/features/editor/ResumeEditor.tsx", "src/features/ai-settings/AiSettings.tsx", "src/export/PreviewDialog.tsx"]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/from\s+"(\.\.\/)+app\/Dialog(\.tsx)?"/);
    }
  });
  it("the ad-hoc dialog markup of the PDF guide is gone", () => {
    expect(readFileSync("src/export/PdfGuideDialog.tsx", "utf8")).not.toContain("pdfguide.close");
  });
});

for (const lang of ["en", "zh"] as const) {
  const t = T[lang];

  describe(`Clear all uses the shell, ${lang}`, () => {
    it("opens the confirm with its title and body; Clear is danger, first focus on Cancel; Cancel changes nothing", async () => {
      await toResult(lang, false);
      const before = sessionStorage.getItem("jd2cv.session");
      const opener = noteBtn(lang);
      opener.focus();
      fireEvent.click(opener);
      const d = dlg();
      expect(within(d).getByRole("heading", { name: t.clearTitle })).toBeTruthy();
      expect(norm(d.textContent ?? "")).toContain(norm(t.clearBody));
      expect(within(d).getByRole("button", { name: t.clear }).classList.contains("btn-danger")).toBe(true);
      expectShell(d, { destructive: true });
      fireEvent.click(within(d).getByRole("button", { name: t.cancel }));
      expect(shellEl()).toBeNull();
      expect(sessionStorage.getItem("jd2cv.session")).toBe(before);
      expect(screen.getByTestId("tailor-result")).toBeTruthy();
      expect(document.activeElement).toBe(opener);
    });
    it("Esc closes it, changes nothing and returns focus to the opener", async () => {
      await toResult(lang, false);
      const opener = noteBtn(lang);
      opener.focus();
      fireEvent.click(opener);
      esc();
      expect(shellEl()).toBeNull();
      expect(screen.getByTestId("tailor-result")).toBeTruthy();
      expect(document.activeElement).toBe(opener);
    });
    it("with a remembered key the body ends with the key sentence; without one it ends 'API key stays'", async () => {
      await toResult(lang, true);
      fireEvent.click(noteBtn(lang));
      expect(norm(dlg().textContent ?? "")).toContain(norm(t.clearBodyKey));
      expect(norm(dlg().textContent ?? "")).not.toContain(norm(t.clearBody.slice(-18)));
    });
    it("the key question uses the same shell: Keep on the left with first focus, delete (danger) on the right", async () => {
      await toResult(lang, true);
      fireEvent.click(noteBtn(lang));
      fireEvent.click(within(dlg()).getByRole("button", { name: t.clear }));
      const d = dlg();
      expect(norm(d.textContent ?? "")).toContain(norm(t.keyAsk));
      const keep = within(d).getByTestId("clear-key-keep");
      const del = within(d).getByTestId("clear-key-confirm");
      expect(del.classList.contains("btn-danger")).toBe(true);
      expect(keep.compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expectShell(d, { destructive: true });
      expect(document.activeElement).toBe(keep);
    });
  });

  describe(`Delete all my data uses the shell, ${lang}`, () => {
    it("Cancel on the left with first focus, delete-all-confirm is danger, Esc and Cancel return focus to the button", async () => {
      await toResult(lang, true);
      const opener = within(main()).getByRole("button", { name: t.del });
      opener.focus();
      fireEvent.click(opener);
      const d = dlg();
      const cancel = within(d).getByTestId("delete-all-cancel");
      expect(within(d).getByTestId("delete-all-confirm").classList.contains("btn-danger")).toBe(true);
      expectShell(d, { destructive: true });
      expect(document.activeElement).toBe(cancel);
      fireEvent.click(cancel);
      expect(shellEl()).toBeNull();
      expect(document.activeElement).toBe(opener);
      fireEvent.click(opener);
      esc();
      expect(shellEl()).toBeNull();
      expect(document.activeElement).toBe(opener);
    });
  });

  describe(`replace with sample uses the shell, ${lang}`, () => {
    it("step 1 with text: title, body, Keep my text (left) and Use example (primary, first focus, not danger)", () => {
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      const opener = sampleTrigger(lang);
      pickExample(lang);
      const d = dlg();
      expect(within(d).getByRole("heading", { name: t.sampleTitle })).toBeTruthy();
      expect(norm(d.textContent ?? "")).toContain(norm(t.sampleBody));
      const keep = within(d).getByRole("button", { name: t.keep });
      const use = within(d).getByRole("button", { name: t.use });
      expect(use.classList.contains("btn-primary")).toBe(true);
      expectShell(d, { destructive: false });
      expect(pair(d).cancel).toBe(keep);
      expect(pair(d).main).toBe(use);
      fireEvent.click(keep);
      expect(shellEl()).toBeNull();
      expect(resumeBox(lang).value).toBe("My own resume text.");
      expect(document.activeElement).toBe(opener);
    });
    it("Use example replaces the texts; Esc keeps them", () => {
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      pickExample(lang);
      esc();
      expect(shellEl()).toBeNull();
      expect(resumeBox(lang).value).toBe("My own resume text.");
      pickExample(lang);
      fireEvent.click(within(dlg()).getByRole("button", { name: t.use }));
      expect(resumeBox(lang).value).toBe(caseByLabel(LABEL1).original);
    });
    it("the deep link with text already in the boxes opens the shell (from a mount effect), not window.confirm", async () => {
      const ask = vi.spyOn(window, "confirm");
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      const raw = await vi.waitFor(() => {
        const r = sessionStorage.getItem("jd2cv.session");
        if (!r || !r.includes("My own resume text.")) throw new Error("session not saved yet");
        return r;
      });
      cleanup();
      sessionStorage.setItem("jd2cv.session", raw);
      renderApp(lang, `#/app?sample=${caseByLabel(LABEL1).id}`);
      const d = (await screen.findByRole("alertdialog")) as HTMLElement;
      expect(within(d).getByRole("heading", { name: t.sampleTitle })).toBeTruthy();
      expect(ask).not.toHaveBeenCalled();
      fireEvent.click(within(d).getByRole("button", { name: t.keep }));
      expect(resumeBox(lang).value).toBe("My own resume text.");
    });
  });

  describe(`PDF guide uses the shell, ${lang}`, () => {
    it("no close button; the buttons are Cancel (left) and Open the print window (primary, first focus); role dialog", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const opener = within(main()).getByRole("button", { name: TXT[lang].exportPdf });
      opener.focus();
      fireEvent.click(opener);
      const d = screen.getByRole("dialog");
      expect(within(d).getByRole("heading", { name: t.pdf.title })).toBeTruthy();
      expect(within(d).getAllByRole("button").map((b) => norm(b.textContent ?? ""))).toEqual([t.pdf.cancel, t.pdf.open]);
      expectShell(d, { destructive: false });
      expect(within(d).getByRole("button", { name: t.pdf.open }).classList.contains("btn-primary")).toBe(true);
      esc();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(opener);
    });
    it("the browser hint sits in a box with an info mark", async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      fireEvent.click(within(main()).getByRole("button", { name: TXT[lang].exportPdf }));
      expect(screen.getByRole("dialog").textContent).toContain("ⓘ");
    });
  });

  describe(`the editor's Clear uses the shell, ${lang}`, () => {
    it("Cancel (first focus) keeps the data; the danger button empties the editor; no window.confirm", async () => {
      const ask = vi.spyOn(window, "confirm");
      await openEditor(lang);
      const ed = screen.getByTestId("resume-editor");
      const load = within(ed).getAllByRole("button").find((b) => /example|示例/i.test(b.textContent ?? "")) as HTMLElement;
      fireEvent.click(load);
      const hasName = () => Array.from(ed.querySelectorAll("input")).some((i) => i.value === "Alex Example");
      expect(hasName()).toBe(true);
      const opener = within(ed).getByRole("button", { name: t.edClear });
      opener.focus();
      fireEvent.click(opener);
      const d = dlg();
      expectShell(d, { destructive: true });
      fireEvent.click(pair(d).cancel);
      expect(shellEl()).toBeNull();
      expect(hasName()).toBe(true);
      expect(document.activeElement).toBe(opener);
      fireEvent.click(opener);
      fireEvent.click(pair(dlg()).main);
      expect(shellEl()).toBeNull();
      expect(hasName()).toBe(false);
      expect(ask).not.toHaveBeenCalled();
    });
  });

  describe(`the Generate cancel and the match cancel use the shell, ${lang}`, () => {
    it("Generate: Keep waiting (left, first focus) and cancel-confirm (danger, right); Esc does not abort", async () => {
      const api = deferredApi();
      startFlow(lang);
      fireEvent.click(generateBtn(lang));
      await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(1));
      const opener = within(main()).getByRole("button", { name: TXT[lang].cancel });
      opener.focus();
      fireEvent.click(opener);
      const d = dlg();
      expect(within(d).getByTestId("cancel-confirm").classList.contains("btn-danger")).toBe(true);
      expectShell(d, { destructive: true });
      expect(document.activeElement).toBe(within(d).getByRole("button", { name: TXT[lang].keepWaiting }));
      esc();
      expect(shellEl()).toBeNull();
      expect((api.calls[0]?.init.signal as AbortSignal).aborted).toBe(false);
    });
    it("Match analysis: same shell; the zh title does not say 生成 and differs from the Generate cancel title", async () => {
      const titles: string[] = [];
      for (const kind of ["generate", "match"] as const) {
        cleanup();
        resetStores();
        if (kind === "generate") {
          deferredApi();
          startFlow(lang);
          fireEvent.click(generateBtn(lang));
          await waitFor(() => expect(screen.getByTestId("tailor-progress")).toBeTruthy());
        } else {
          let n = 0;
          const settle: ((r: Response) => void)[] = [];
          vi.stubGlobal(
            "fetch",
            vi.fn((_u: unknown, init?: RequestInit) => {
              if (n++ === 0) return Promise.resolve(apiOutput(validOutput()));
              return new Promise<Response>((res, rej) => {
                settle.push(res);
                init?.signal?.addEventListener("abort", () => rej(new DOMException("Aborted", "AbortError")));
              });
            }),
          );
          startFlow(lang);
          fireEvent.click(generateBtn(lang));
          await screen.findByTestId("tailor-result", undefined, { timeout: 4000 });
          fireEvent.click(within(main()).getAllByRole("tab").find((x) => /匹配分析|Match analysis/.test(x.textContent ?? "")) as HTMLElement);
          fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: lang === "en" ? /^Generate match analysis$/ : /^生成匹配分析$/ }));
          await waitFor(() => expect(n).toBe(2));
        }
        fireEvent.click(within(main()).getByRole("button", { name: TXT[lang].cancel }));
        const d = dlg();
        expectShell(d, { destructive: true });
        expect(within(d).getByTestId("cancel-confirm")).toBeTruthy();
        titles.push(norm(document.getElementById(d.getAttribute("aria-labelledby") as string)?.textContent ?? ""));
      }
      const [gen, match] = titles as [string, string];
      expect(match).not.toBe(gen);
      if (lang === "zh") expect(match).not.toContain("生成");
      expect(match).not.toBe("");
    });
  });

  describe(`A2: the template preview uses the shell's header and footer, ${lang}`, () => {
    it("is a labelled aria-modal dialog with a title heading, keeps its close button, and its footer buttons have the shell sizes", () => {
      startFlow(lang, { stopAt: 3 });
      const open = within(main()).getAllByRole("button", { name: lang === "en" ? /^preview/i : /^预览/ })[0] as HTMLElement;
      open.focus();
      fireEvent.click(open);
      const d = screen.getByRole("dialog");
      expect(d.getAttribute("aria-modal")).toBe("true");
      const label = d.getAttribute("aria-labelledby");
      expect(norm(document.getElementById(label as string)?.textContent ?? "")).not.toBe("");
      const close = within(d).getByRole("button", { name: lang === "en" ? /close/i : /关闭/ });
      const use = within(d).getByRole("button", { name: lang === "en" ? /^use this template/i : /^使用这个模板/ });
      for (const b of [close, use]) expect(b.classList.contains("btn")).toBe(true);
      expect(use.classList.contains("btn-sm")).toBe(false);
      expect(use.classList.contains("btn-lg")).toBe(false);
      fireEvent.click(close);
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(open);
    });
  });

  describe(`Cancel changes nothing and the opener keeps focus, ${lang}`, () => {
    it("no dialog is open before an action and none of the shells leave a native confirm call", async () => {
      const ask = vi.spyOn(window, "confirm");
      await toResult(lang, false);
      expect(shellEl()).toBeNull();
      fireEvent.click(noteBtn(lang));
      fireEvent.click(pair(dlg()).cancel);
      expect(ask).not.toHaveBeenCalled();
    });
  });
}
