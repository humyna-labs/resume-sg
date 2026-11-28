// resume-sg#76 criteria 1 to 6, 8 and 9 (unit, both UI languages): colours, icons and quotes in the match analysis, and the
// prepared analysis of the examples. Fake fetch, fake key, synthetic data only.
//
// Hooks the builder must provide in the match tab (inside role="tabpanel"), on top of those of match-analysis.test.tsx:
//  - each requirement of "职位要求": data-testid="match-req" with data-status="evidence|partial|missing" and the class
//    `match-<status>` (match-evidence / match-partial / match-missing); inside it, in this DOM order:
//      data-testid="match-req-status": the state label = an aria-hidden icon element (data-icon="check" | "half" | "cross",
//        an <svg> or an empty element drawn by CSS, never a text character) followed by the state text of the dictionary
//        (match.status.*); then data-testid="match-req-quote": the job description's sentence (jdQuote);
//      data-testid="match-req-evidence": "你的原文 / From your resume" + the quote inside a <mark> (evidenceQuote), or, for a
//        missing item without a quote, "原简历里没有找到相关内容 / Not found in your original resume";
//      data-testid="match-req-note": the note, last in the item, with class `fsmall`.
//  - the three counts data-testid="match-count-<status>" carry the class `match-<status>`.
//  - strengths (data-testid="match-strength") carry the class `match-evidence` and an aria-hidden [data-icon="check"];
//    gaps (data-testid="match-gap") carry `match-partial` and an aria-hidden [data-icon="warn"];
//    questions (match-question) and questions to ask (match-ask) carry no match-<status> class and no [data-icon].
//  - the "Example result (no AI call)" label as plain text inside the tabpanel; the missing-key message as role="alert" there.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkMatch } from "../../src/ai/match.ts";
import type { MatchOutput } from "../../src/ai/types.ts";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { FAKE_KEY, apiOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { JD_MATCH, Q, matchResponse, validMatch } from "../fixtures/match.ts";
import { LABEL1, LABEL2, caseByLabel } from "../fixtures/sample-cases.ts";
import { leafValues } from "./dict-helpers.ts";
import {
  activate, generateBtn, goNext, main, norm, renderApp, resetStores, resultView, scriptedApi, startFlow, withKey,
} from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";
import { preparedMatch } from "./match-highlight-helpers.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const en = pick(enMod, "en");
const zh = pick(zhMod, "zh");
const DICT = { en, zh } as const;
const LANGS = ["en", "zh"] as const;
const SLOT = "jd2cv.session";
const API = "https://api.anthropic.com/v1/messages";
const STATUSES = ["evidence", "partial", "missing"] as const;
const ICON = { evidence: "check", partial: "half", missing: "cross" } as const;

const T = {
  en: {
    tab: /Match analysis/,
    gen: /^Generate match analysis$/,
    from: "From your resume",
    notFound: "Not found in your original resume",
    example: "Example result (no AI call)",
    needKey: "Match analysis needs an API key in AI settings",
    trigger: /try an example/i,
  },
  zh: {
    tab: /匹配分析/,
    gen: /^生成匹配分析$/,
    from: "你的原文",
    notFound: "原简历里没有找到相关内容",
    example: "示例结果（未调用 AI）",
    needKey: "匹配分析需要先在 AI 设置里填好 API key",
    trigger: /用示例试试/,
  },
} as const;
const KEY_WORDS = { [LABEL1]: /backend engineer|后端工程师/i, [LABEL2]: /growth operations|增长运营/i } as const;

const tabs = () => within(main()).getAllByRole("tab");
const openTab = (lang: L) => fireEvent.click(tabs().find((x) => T[lang].tab.test(x.textContent ?? "")) as HTMLElement);
const panel = () => screen.getByRole("tabpanel");
const panelText = () => norm(panel().textContent ?? "");
const ids = (id: string) => within(panel()).queryAllByTestId(id);
const statusText = (lang: L, s: (typeof STATUSES)[number]) => DICT[lang][`match.status.${s}`] as string;
const posts = (api: ReturnType<typeof scriptedApi>) => api.calls.filter((c) => c.url === API);
const icons = (el: Element) => Array.from(el.querySelectorAll("[data-icon]"));
const stateOf = (el: Element) => STATUSES.find((s) => el.classList.contains(`match-${s}`));

/** With a key: walk the flow with the match JD, generate, open the tab and run the real analysis with `out`. */
async function keyedAnalysis(lang: L, out: MatchOutput) {
  const api = scriptedApi([() => apiOutput(validOutput()), () => matchResponse(out)]);
  startFlow(lang, { jd: JD_MATCH });
  fireEvent.click(generateBtn(lang));
  await resultView();
  openTab(lang);
  fireEvent.click(within(panel()).getByRole("button", { name: T[lang].gen }));
  await waitFor(() => expect(ids("match-req").length).toBeGreaterThan(0), { timeout: 4000 });
  return api;
}

/** No key: choose the example, walk to step 4, Generate (a prepared result, no request). */
async function exampleResult(lang: L, label: string) {
  renderApp(lang);
  const trig = within(main()).getByRole("button", { name: T[lang].trigger });
  fireEvent.click(trig);
  const re = KEY_WORDS[label as keyof typeof KEY_WORDS];
  const item = screen.getAllByRole("button").find((e) => e !== trig && re.test(e.textContent ?? "") && !e.closest("[data-testid=step-footer]"));
  activate(item as HTMLElement);
  goNext();
  goNext();
  goNext();
  fireEvent.click(generateBtn(lang));
  await resultView();
}
/** The session JSON of an example result, kept for a reload under other conditions. */
async function savedExampleSession(lang: L): Promise<string> {
  await exampleResult(lang, LABEL1);
  let raw = "";
  await waitFor(() => {
    raw = sessionStorage.getItem(SLOT) ?? "";
    expect((JSON.parse(raw || "{}") as { result?: unknown }).result).toBeTruthy();
  }, { timeout: 3000 });
  return raw;
}

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

for (const lang of LANGS) {
  const t = T[lang];

  describe(`criteria 1 and 3: the requirements, ${lang}`, () => {
    it("each item has its state class, an aria-hidden icon, the state text, the quote, and the note last in small text", async () => {
      await keyedAnalysis(lang, validMatch());
      const items = ids("match-req");
      expect(items).toHaveLength(5);
      const seen: string[] = [];
      for (const li of items) {
        const status = li.getAttribute("data-status") as (typeof STATUSES)[number];
        expect(STATUSES).toContain(status);
        seen.push(status);
        expect(stateOf(li), "state class").toBe(status);
        for (const other of STATUSES.filter((s) => s !== status)) expect(li.classList.contains(`match-${other}`)).toBe(false);
        const label = within(li).getByTestId("match-req-status");
        expect(label.textContent).toContain(statusText(lang, status));
        const icon = icons(label);
        expect(icon).toHaveLength(1);
        expect(icon[0]?.getAttribute("data-icon")).toBe(ICON[status]);
        expect(icon[0]?.getAttribute("aria-hidden")).toBe("true");
        expect((icon[0]?.textContent ?? "").trim(), "icon is drawn, not a text character").toBe("");
        const quote = within(li).getByTestId("match-req-quote");
        // order: state label, then the JD sentence, then the evidence line, then the note
        expect(label.compareDocumentPosition(quote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        const note = within(li).getByTestId("match-req-note");
        expect(note.classList.contains("fsmall")).toBe(true);
        expect(li.lastElementChild).toBe(note);
        const ev = within(li).getByTestId("match-req-evidence");
        expect(quote.compareDocumentPosition(ev) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(ev.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      expect(seen).toEqual(["evidence", "evidence", "evidence", "partial", "missing"]);
    });

    it("evidence and partial items read 'From your resume: <quote>' with the quote highlighted; the missing one says not found", async () => {
      const out = validMatch();
      await keyedAnalysis(lang, out);
      const items = ids("match-req");
      out.requirements.forEach((r, i) => {
        const li = items[i] as HTMLElement;
        expect(within(li).getByTestId("match-req-quote").textContent).toContain(r.jdQuote);
        const ev = within(li).getByTestId("match-req-evidence");
        if (r.status === "missing") {
          expect(norm(ev.textContent ?? "")).toContain(t.notFound);
          expect(norm(ev.textContent ?? "")).not.toContain(t.from);
          expect(ev.querySelector("mark")).toBeNull();
        } else {
          expect(norm(ev.textContent ?? "")).toContain(t.from);
          expect(norm(ev.textContent ?? "")).not.toContain(t.notFound);
          const mark = ev.querySelector("mark");
          expect(mark, "highlighted quote").not.toBeNull();
          expect(norm(mark?.textContent ?? "")).toBe(norm(r.evidenceQuote as string));
        }
      });
    });

    it("keeps the job description's order, not the order of the statuses", async () => {
      const o = validMatch();
      const r = o.requirements;
      o.requirements = [r[4], r[0], r[3], r[1], r[2]] as MatchOutput["requirements"];
      await keyedAnalysis(lang, o);
      expect(ids("match-req").map((li) => within(li).getByTestId("match-req-quote").textContent)).toEqual([Q.rust, Q.years, Q.lead, Q.kafka, Q.idem]);
      expect(ids("match-req").map((li) => li.getAttribute("data-status"))).toEqual(["missing", "evidence", "partial", "evidence", "evidence"]);
    });

    it("the state text is in the accessible content (not only the colour or the icon)", async () => {
      await keyedAnalysis(lang, validMatch());
      for (const li of ids("match-req")) {
        const status = li.getAttribute("data-status") as (typeof STATUSES)[number];
        const label = within(li).getByTestId("match-req-status");
        expect(label.getAttribute("aria-hidden")).not.toBe("true");
        expect(label.closest("[aria-hidden=true]")).toBeNull();
        expect(within(label).getByText(statusText(lang, status), { exact: false })).toBeTruthy();
      }
      // no emoji or pictograph characters anywhere in the panel
      expect(panelText()).not.toMatch(/\p{Extended_Pictographic}|[✓✔✕✖✗⚠◐]/u);
    });
  });

  describe(`criterion 2: the counts, ${lang}`, () => {
    it("each count has its state class (partial is its own colour, no longer the missing one), numbers only", async () => {
      await keyedAnalysis(lang, validMatch());
      const want = { evidence: 3, partial: 1, missing: 1 } as const;
      for (const s of STATUSES) {
        const el = ids(`match-count-${s}`)[0] as HTMLElement;
        expect(stateOf(el), s).toBe(s);
        expect(el.textContent).toMatch(new RegExp(`\\b${want[s]}\\b`));
        expect(el.textContent).not.toMatch(/%|\//);
      }
      expect(ids("match-count-partial")[0]?.classList.contains("match-missing")).toBe(false);
      expect(ids("match-count-partial")[0]?.classList.contains("r")).toBe(false);
      expect(ids("match-count-missing")[0]?.classList.contains("match-partial")).toBe(false);
      expect(panel().querySelector("progress, meter, [role=progressbar], [role=meter]")).toBeNull();
      expect(panelText()).not.toMatch(/score|得分|评分|分数|\d+\s*%|\d+\s*\/\s*\d+/i);
    });
  });

  describe(`criterion 4: strengths, gaps and questions, ${lang}`, () => {
    it("strengths: green state class and a check icon; gaps: amber and a warning icon; questions: neutral", async () => {
      await keyedAnalysis(lang, validMatch());
      for (const s of ids("match-strength")) {
        expect(stateOf(s)).toBe("evidence");
        const ic = icons(s);
        expect(ic).toHaveLength(1);
        expect(ic[0]?.getAttribute("data-icon")).toBe("check");
        expect(ic[0]?.getAttribute("aria-hidden")).toBe("true");
      }
      expect(ids("match-gap").length).toBeGreaterThan(0);
      for (const g of ids("match-gap")) {
        expect(stateOf(g)).toBe("partial");
        const ic = icons(g);
        expect(ic).toHaveLength(1);
        expect(ic[0]?.getAttribute("data-icon")).toBe("warn");
        expect(ic[0]?.getAttribute("aria-hidden")).toBe("true");
      }
      for (const el of [...ids("match-question"), ...ids("match-ask")]) {
        expect(stateOf(el)).toBeUndefined();
        expect(icons(el)).toHaveLength(0);
        expect(el.querySelector("[class*=match-]")).toBeNull();
      }
      expect(ids("match-question")).toHaveLength(5);
      expect(ids("match-ask")).toHaveLength(2);
    });
  });

  describe(`criterion 6: the new strings, ${lang}`, () => {
    it("From your resume, Not found, and the missing-key message are in the dictionary of this language", () => {
      const values = leafValues(DICT[lang]).map(norm);
      for (const s of [t.from, t.notFound, t.needKey]) expect(values.some((v) => v.includes(s)), s).toBe(true);
    });
  });

  describe(`criterion 8: no key, an example result, ${lang}`, () => {
    for (const label of [LABEL1, LABEL2]) {
      it(`${label}: the prepared analysis is shown at once, through checkMatch, labelled, with no request`, async () => {
        const sc = caseByLabel(label);
        const m = preparedMatch(sc) as MatchOutput;
        expect(m, "no prepared MatchOutput on the case").toBeTruthy();
        const api = scriptedApi([() => matchResponse(validMatch())]);
        await exampleResult(lang, label);
        openTab(lang);
        expect(within(panel()).queryByRole("button", { name: t.gen })).toBeNull();
        expect(panelText()).toContain(norm(t.example));
        const kept = checkMatch(sc.original, sc.jd, m).kept;
        const items = ids("match-req");
        expect(items).toHaveLength(kept.requirements.length);
        kept.requirements.forEach((r, i) => {
          expect(items[i]?.getAttribute("data-status")).toBe(r.status);
          expect(items[i]?.textContent).toContain(r.jdQuote);
          if (r.evidenceQuote) expect(norm(items[i]?.textContent ?? "")).toContain(norm(r.evidenceQuote));
        });
        for (const s of STATUSES) {
          expect(ids(`match-count-${s}`)[0]?.textContent).toMatch(new RegExp(`\\b${kept.requirements.filter((r) => r.status === s).length}\\b`));
        }
        expect(ids("match-count-evidence").length).toBe(1);
        expect(items.filter((x) => x.getAttribute("data-status") === "evidence").length).toBeGreaterThanOrEqual(3);
        expect(items.filter((x) => x.getAttribute("data-status") === "partial").length).toBeGreaterThanOrEqual(1);
        // resume-sg#81: growth-zh has no missing requirement; backend-en keeps its real one
        const missing = items.filter((x) => x.getAttribute("data-status") === "missing").length;
        if (label === LABEL1) expect(missing).toBeGreaterThanOrEqual(1);
        else expect(missing).toBe(0);
        expect(ids("match-strength")).toHaveLength(kept.strengths.length);
        expect(ids("match-gap")).toHaveLength(kept.gaps.length);
        expect(ids("match-question")).toHaveLength(kept.interviewQuestions.length);
        expect(ids("match-ask")).toHaveLength(kept.questionsToAsk.length);
        expect(api.fetch).not.toHaveBeenCalled();
      });
    }

    it("a real (non-example) analysis carries no Example label", async () => {
      await keyedAnalysis(lang, validMatch());
      expect(panelText()).not.toContain(norm(t.example));
    });

    it("with a key the button is still there and one click is one real request", async () => {
      const raw = await savedExampleSession(lang);
      cleanup();
      resetStores();
      withKey();
      sessionStorage.setItem(SLOT, raw);
      const sc = caseByLabel(LABEL1);
      const out = preparedMatch(sc) as MatchOutput;
      const api = scriptedApi([() => matchResponse(out)]);
      renderApp(lang);
      await resultView();
      openTab(lang);
      const btn = within(panel()).getByRole("button", { name: t.gen }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      expect(posts(api)).toHaveLength(0);
      fireEvent.click(btn);
      await waitFor(() => expect(ids("match-req").length).toBeGreaterThan(0), { timeout: 4000 });
      expect(posts(api)).toHaveLength(1);
      expect(posts(api)[0]?.init.headers).toBeTruthy();
      expect(JSON.stringify(posts(api)[0]?.init.headers)).toContain(FAKE_KEY);
    });
  });

  describe(`criterion 9: no key and a result that is not an example, ${lang}`, () => {
    it("Generate shows the key message, sends nothing, and the button stays", async () => {
      // a real result made with a key, then reloaded in a tab that has no key
      const api0 = scriptedApi([() => apiOutput(validOutput())]);
      startFlow(lang, { jd: JD_MATCH });
      fireEvent.click(generateBtn(lang));
      await resultView();
      let raw = "";
      await waitFor(() => {
        raw = sessionStorage.getItem(SLOT) ?? "";
        expect((JSON.parse(raw || "{}") as { result?: unknown }).result).toBeTruthy();
      }, { timeout: 3000 });
      expect(api0.fetch).toHaveBeenCalledTimes(1);
      cleanup();
      resetStores();
      sessionStorage.setItem(SLOT, raw);
      const api = scriptedApi([() => matchResponse(validMatch())]);
      renderApp(lang);
      await resultView();
      openTab(lang);
      const btn = within(panel()).getByRole("button", { name: t.gen }) as HTMLButtonElement;
      expect(panelText()).not.toContain(norm(t.needKey));
      fireEvent.click(btn);
      const alert = await within(panel()).findByRole("alert");
      expect(norm(alert.textContent ?? "")).toContain(t.needKey);
      expect(api.fetch).not.toHaveBeenCalled();
      expect(within(panel()).getByRole("button", { name: t.gen })).toBeTruthy();
      expect(ids("match-req")).toHaveLength(0);
    });
  });
}
