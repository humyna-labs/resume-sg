// resume-sg#21 (sample mode) criteria 2 to 5 (unit). Synthetic data, fake keys, fake fetch only.
//
// Hooks the builder must provide (the issue names the texts, not the hooks):
//  - on step 1, inside <main>, next to the resume textarea: a button (or link / select) named "Try an example" /
//    "用示例试试". Activating it offers the two cases as menu items, options, buttons, radios or links named with
//    each case's label (the label contains "Backend engineer" / "后端工程师" and "Growth operations" / "增长运营").
//    A <select> works too: the trigger is then a combobox and the cases are its options.
//  - the label of a prepared result is plain text inside <main>: "Example result (no AI call)" / "示例结果（未调用 AI）".
//  - everything else: the wizard and result hooks of tests/unit/flow-helpers.tsx.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { LABEL1, LABEL2, caseByLabel } from "../fixtures/sample-cases.ts";
import type { SampleCase } from "../fixtures/sample-cases.ts";
import {
  TXT,
  activate,
  backBtn,
  control,
  generateBtn,
  goNext,
  isSelected,
  jdBox,
  main,
  mainText,
  norm,
  renderApp,
  resetStores,
  resultView,
  resumeBox,
  scriptedApi,
  typeInto,
  withKey,
} from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const LANGS = ["en", "zh"] as const;
const T = {
  en: {
    trigger: /try an example/i,
    label: "Example result (no AI call)",
    templates: [/^classic/i, /^modern/i],
    modes: [/^balanced$/i, /^results-first$/i],
    tabs: ["Check", "What changed", "Not in this version"],
  },
  zh: {
    trigger: /用示例试试/,
    label: "示例结果（未调用 AI）",
    templates: [/^经典/, /^清新/],
    modes: [/^均衡$/, /^突出成果$/],
    tabs: ["核对结果", "改动清单", "本版未放入"],
  },
} as const;
const KEY_WORDS = { [LABEL1]: /backend engineer|后端工程师/i, [LABEL2]: /growth operations|增长运营/i } as const;
const OUT_LANG = { en: "English", zh: "中文" } as const;
const NOT_INCLUDED = {
  [LABEL1]: ["Organised the company hackathon for 60 participants.", "Wrote internal tools for log search."],
  [LABEL2]: ["组织部门年会。", "整理用户反馈，每月输出反馈报告。"],
} as const;
const NAME = { [LABEL1]: "Jamie Lin", [LABEL2]: "王小雨" } as const;
const SLOT = "jd2cv.session";
/** #87: the replace-with-sample question on the shell (it replaces window.confirm). */
const ASK = {
  en: { title: "Replace your text with the example?", body: "Your own text is in the boxes. The example will replace it.", keep: "Keep my text", use: "Use example" },
  zh: { title: "用示例替换现在的内容？", body: "输入框里已经有你的内容。换成示例后，你的内容会被替换。", keep: "保留我的内容", use: "换成示例" },
} as const;

const trigger = (lang: L): HTMLElement => {
  for (const role of ["button", "combobox", "link"] as const) {
    const hit = within(main()).queryAllByRole(role, { name: T[lang].trigger })[0];
    if (hit) return hit;
  }
  throw new Error(`no "Try an example" control in <main> (${lang})`);
};
/** Open the example control and choose the case with `label`. */
function chooseExample(lang: L, label: string) {
  const trig = trigger(lang);
  const re = KEY_WORDS[label as keyof typeof KEY_WORDS];
  if (trig.tagName === "SELECT") {
    const opt = within(trig).getAllByRole("option").find((o) => re.test(o.textContent ?? ""));
    if (!opt) throw new Error(`the select has no option for ${label}`);
    fireEvent.change(trig, { target: { value: (opt as HTMLOptionElement).value } });
    return;
  }
  fireEvent.click(trig);
  for (const role of ["menuitem", "option", "radio", "button", "link", "menuitemradio"] as const) {
    const hit = screen.queryAllByRole(role).find((e) => e !== trig && re.test(e.textContent ?? "") && !e.closest("[data-testid=step-footer]"));
    if (hit) {
      activate(hit);
      return;
    }
  }
  throw new Error(`the example control offers no item for ${label}`);
}
const offered = (lang: L): string[] => {
  const trig = trigger(lang);
  if (trig.tagName !== "SELECT") fireEvent.click(trig);
  const labels: string[] = [];
  for (const label of [LABEL1, LABEL2] as const) {
    const re = KEY_WORDS[label];
    const roles = ["menuitem", "option", "radio", "button", "link", "menuitemradio"] as const;
    if (roles.some((r) => screen.queryAllByRole(r).some((e) => e !== trig && re.test(e.textContent ?? "")))) labels.push(label);
  }
  return labels;
};
const hints = () => Array.from(screen.getByTestId("generate-hint").querySelectorAll<HTMLElement>("[data-hint]"));
const noHint = () => screen.queryByTestId("generate-hint")?.querySelectorAll("[data-hint]").length ?? 0;

/** From step 1 with the texts already in place, walk to step 4. */
const toStep4 = () => {
  goNext();
  goNext();
  goNext();
};
/** Render with no key, choose the case, walk to step 4. */
function sampleToStep4(lang: L, label: string) {
  renderApp(lang);
  chooseExample(lang, label);
  toStep4();
}
const readBlob = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsText(b);
  });
const created: Blob[] = [];
function stubDownload() {
  created.length = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn((blob: Blob) => {
      created.push(blob);
      return `blob:test/${created.length}`;
    }),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
}

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const k of ["createObjectURL", "revokeObjectURL"] as const) Reflect.deleteProperty(URL, k);
  resetStores();
});

for (const lang of LANGS) {
  const t = T[lang];
  const c = TXT[lang];

  describe(`criterion 2: Try an example, ${lang}`, () => {
    it("sits on step 1 next to the resume textarea and offers the two cases", () => {
      renderApp(lang);
      expect(trigger(lang)).toBeTruthy();
      expect(offered(lang)).toEqual([LABEL1, LABEL2]);
    });
    for (const label of [LABEL1, LABEL2] as const) {
      it(`choosing "${label}" fills both textareas and sets mode and output language`, () => {
        const sc: SampleCase = caseByLabel(label);
        renderApp(lang);
        chooseExample(lang, label);
        expect(screen.queryByRole("alertdialog")).toBeNull(); // no dialog is open
        expect(resumeBox(lang).value).toBe(sc.original);
        goNext();
        expect(jdBox(lang).value).toBe(sc.jd);
        goNext();
        const modeIdx = sc.mode === "balanced" ? 0 : 1;
        expect(isSelected(control(t.modes[modeIdx] as RegExp))).toBe(true);
        expect(isSelected(control(t.modes[1 - modeIdx] as RegExp))).toBe(false);
        expect(isSelected(control(OUT_LANG[sc.lang as "en" | "zh"]))).toBe(true);
        expect(isSelected(control(OUT_LANG[sc.lang === "en" ? "zh" : "en"]))).toBe(false);
      });
    }
    it("with both textareas empty it does not ask", () => {
      renderApp(lang);
      chooseExample(lang, LABEL1);
      expect(screen.queryByRole("alertdialog")).toBeNull(); // no dialog is open
      expect(resumeBox(lang).value).toBe(caseByLabel(LABEL1).original);
    });
    it("with text in the resume textarea it asks first; Keep my text changes nothing", () => {
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      chooseExample(lang, LABEL1);
      const d = screen.getByRole("alertdialog"); // #87: the shell, not window.confirm
      expect(within(d).getByRole("heading", { name: ASK[lang].title })).toBeTruthy();
      expect(norm(d.textContent ?? "")).toContain(norm(ASK[lang].body));
      fireEvent.click(within(d).getByRole("button", { name: ASK[lang].keep }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(resumeBox(lang).value).toBe("My own resume text.");
      goNext();
      expect(jdBox(lang).value).toBe("");
    });
    it("with text in the resume textarea, Use example replaces both texts", () => {
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      chooseExample(lang, LABEL2);
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: ASK[lang].use }));
      expect(resumeBox(lang).value).toBe(caseByLabel(LABEL2).original);
      goNext();
      expect(jdBox(lang).value).toBe(caseByLabel(LABEL2).jd);
    });
    it("with text only in the job description it still asks", () => {
      renderApp(lang);
      typeInto(resumeBox(lang), "My own resume text.");
      goNext();
      typeInto(jdBox(lang), "My own job description.");
      fireEvent.click(backBtn(lang));
      typeInto(resumeBox(lang), "  ");
      chooseExample(lang, LABEL1);
      const d = screen.getByRole("alertdialog");
      fireEvent.click(within(d).getByRole("button", { name: ASK[lang].keep }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(resumeBox(lang).value).toBe("  ");
    });
  });

  for (const label of [LABEL1, LABEL2] as const) {
    describe(`criterion 3: no key, prepared result of "${label}", ${lang}`, () => {
      it("Generate is enabled with no hint, sends no request, and shows the labelled prepared result", async () => {
        const sc = caseByLabel(label);
        const api = scriptedApi([() => apiOutput(validOutput())]);
        sampleToStep4(lang, label);
        expect(generateBtn(lang).disabled).toBe(false);
        expect(noHint()).toBe(0);
        fireEvent.click(generateBtn(lang));
        await resultView();
        expect(mainText()).toContain(norm(t.label));
        expect(screen.getByTestId("resume-preview").textContent).toContain(NAME[label as keyof typeof NAME]);
        expect(norm(screen.getByTestId("resume-preview").textContent ?? "")).toContain(norm(sc.output.resume.basics.name));
        expect(api.fetch).not.toHaveBeenCalled();
      });
      it("the Check, What changed and Not in this version tabs show the case's content", async () => {
        const sc = caseByLabel(label);
        scriptedApi([() => apiOutput(validOutput())]);
        sampleToStep4(lang, label);
        fireEvent.click(generateBtn(lang));
        await resultView();
        const tab = (i: number) =>
          within(main()).getAllByRole("tab").find((x) => (x.textContent ?? "").includes(t.tabs[i] as string)) as HTMLElement;
        expect(tab(0)).toBeTruthy();
        fireEvent.click(tab(1));
        for (const ch of sc.output.changes) expect(mainText()).toContain(norm(ch.what));
        fireEvent.click(tab(2));
        for (const line of NOT_INCLUDED[label as keyof typeof NOT_INCLUDED]) expect(mainText()).toContain(norm(line));
        fireEvent.click(tab(0));
        expect(mainText()).not.toMatch(/possibly missing|可能遗漏/);
        expect(screen.queryAllByRole("button", { name: c.remove })).toHaveLength(0);
      });
      it("export is enabled, the template switch works, Edit result opens the editor", async () => {
        scriptedApi([() => apiOutput(validOutput())]);
        sampleToStep4(lang, label);
        fireEvent.click(generateBtn(lang));
        await resultView();
        expect((within(main()).getByRole("button", { name: c.exportPdf }) as HTMLButtonElement).disabled).toBe(false);
        expect((within(main()).getByRole("button", { name: c.exportMd }) as HTMLButtonElement).disabled).toBe(false);
        const before = screen.getByTestId("resume-preview").getAttribute("data-template");
        activate(control(t.templates[1] as RegExp, screen.getByTestId("tailor-toolbar")));
        await waitFor(() => expect(screen.getByTestId("resume-preview").getAttribute("data-template")).not.toBe(before));
        expect(mainText()).toContain(norm(t.label));
        fireEvent.click(within(main()).getByRole("button", { name: c.editResult }));
        await waitFor(() => expect(screen.getByTestId("resume-editor")).toBeTruthy());
      });
      it("Download Markdown holds the prepared resume", async () => {
        const sc = caseByLabel(label);
        stubDownload();
        scriptedApi([() => apiOutput(validOutput())]);
        sampleToStep4(lang, label);
        fireEvent.click(generateBtn(lang));
        await resultView();
        fireEvent.click(within(main()).getByRole("button", { name: c.exportMd }));
        await waitFor(() => expect(created).toHaveLength(1));
        const text = await readBlob(created[0] as Blob);
        expect(text).toContain(NAME[label as keyof typeof NAME]);
        expect(text).toContain(sc.output.resume.basics.email);
      });
    });
  }

  describe(`criterion 4: editing a sample makes it the user's own input, ${lang}`, () => {
    it("without a key: editing the resume text disables Generate again with the key hint", () => {
      renderApp(lang);
      chooseExample(lang, LABEL1);
      typeInto(resumeBox(lang), `${caseByLabel(LABEL1).original}\nExtra line.`);
      toStep4();
      expect(generateBtn(lang).disabled).toBe(true);
      expect(hints().map((h) => h.dataset.hint)).toEqual(["key"]);
      expect(norm(hints()[0]?.textContent ?? "")).not.toBe("");
    });
    it("without a key: editing the job description disables Generate again with the key hint", () => {
      renderApp(lang);
      chooseExample(lang, LABEL2);
      goNext();
      typeInto(jdBox(lang), `${caseByLabel(LABEL2).jd}\n- 加一条要求`);
      goNext();
      goNext();
      expect(generateBtn(lang).disabled).toBe(true);
      expect(hints().map((h) => h.dataset.hint)).toEqual(["key"]);
    });
    it("with a key: one real request, only after the click, and no Example label on the result", async () => {
      withKey();
      const api = scriptedApi([() => apiOutput(validOutput())]);
      renderApp(lang);
      chooseExample(lang, LABEL1);
      typeInto(resumeBox(lang), `${caseByLabel(LABEL1).original}\nExtra line.`);
      toStep4();
      expect(api.fetch).not.toHaveBeenCalled();
      expect(generateBtn(lang).disabled).toBe(false);
      fireEvent.click(generateBtn(lang));
      await resultView();
      expect(api.fetch).toHaveBeenCalledTimes(1);
      expect(mainText()).not.toContain(norm(t.label));
    });
  });

  describe(`criterion 5: autosave keeps the sample, ${lang}`, () => {
    it("the sample input and result are saved, and after a reload the result keeps its Example label", async () => {
      const sc = caseByLabel(LABEL1);
      const api = scriptedApi([() => apiOutput(validOutput())]);
      sampleToStep4(lang, LABEL1);
      fireEvent.click(generateBtn(lang));
      await resultView();
      let raw = "";
      await waitFor(
        () => {
          raw = sessionStorage.getItem(SLOT) ?? "";
          const s = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
          expect(s?.original).toBe(sc.original);
          expect(s?.jd).toBe(sc.jd);
          expect(s?.result).toBeTruthy();
        },
        { timeout: 3000 },
      );
      cleanup();
      sessionStorage.clear();
      sessionStorage.setItem(SLOT, raw);
      renderApp(lang);
      await resultView();
      expect(mainText()).toContain(norm(t.label));
      expect(norm(screen.getByTestId("resume-preview").textContent ?? "")).toContain("Jamie Lin");
      expect(api.fetch).not.toHaveBeenCalled();
    });
    it("a draft with the sample filled in but not generated is restored with Generate still enabled without a key", async () => {
      renderApp(lang);
      chooseExample(lang, LABEL2);
      toStep4();
      let raw = "";
      await waitFor(
        () => {
          raw = sessionStorage.getItem(SLOT) ?? "";
          expect((JSON.parse(raw || "{}") as { original?: string }).original).toBe(caseByLabel(LABEL2).original);
        },
        { timeout: 3000 },
      );
      cleanup();
      sessionStorage.clear();
      sessionStorage.setItem(SLOT, raw);
      renderApp(lang);
      expect(generateBtn(lang).disabled).toBe(false);
    });
  });
}
