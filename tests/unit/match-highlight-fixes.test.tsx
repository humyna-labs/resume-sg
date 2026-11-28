// resume-sg#81 criteria 1 to 5 (unit): the prepared analysis of growth-zh and backend-en quotes requirement lines only, and the
// "needs an API key" message of the match tab clears once a key is set. Synthetic data only; fake fetch, fake key.
//
// Hooks: the prepared analysis is found the way tests/unit/match-highlight-helpers.ts finds it (any property of a case holding a
// MatchOutput). For the key message the user path is: result without a key -> match tab -> Generate (message, role="alert") ->
// "Edit input and regenerate" -> step 4 -> type a key in the key field -> the "Back" button of step 4 (dictionary key flow.back) ->
// match tab again: the message must be gone and the Generate button back, with no request sent.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkMatch } from "../../src/ai/match.ts";
import type { MatchOutput } from "../../src/ai/types.ts";
import * as enMod from "../../src/i18n/en.ts";
import * as zhMod from "../../src/i18n/zh.ts";
import { FAKE_KEY, apiOutput, validOutput } from "../fixtures/tailor-flow.ts";
import { JD_MATCH } from "../fixtures/match.ts";
import { sseText } from "../fixtures/sse.ts";
import { LABEL1, LABEL2, caseByLabel } from "../fixtures/sample-cases.ts";
import { TXT, generateBtn, goNext, main, norm, renderApp, resetStores, resultView, scriptedApi, startFlow } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";
import { preparedMatch } from "./match-highlight-helpers.ts";

type Dict = Record<string, string>;
const pick = (m: Record<string, unknown>, name: string): Dict => (m.default ?? m[name]) as Dict;
const DICT = { en: pick(enMod, "en"), zh: pick(zhMod, "zh") } as const;
const SLOT = "jd2cv.session";
const API = "https://api.anthropic.com/v1/messages";
const T = {
  en: { tab: /Match analysis/, gen: /^Generate match analysis$/, needKey: "Match analysis needs an API key in AI settings" },
  zh: { tab: /匹配分析/, gen: /^生成匹配分析$/, needKey: "匹配分析需要先在 AI 设置里填好 API key" },
} as const;

const GROWTH = () => caseByLabel(LABEL2);
const BACKEND = () => caseByLabel(LABEL1);
const prepared = (c: ReturnType<typeof caseByLabel>) => {
  const m = preparedMatch(c);
  expect(m, "no prepared MatchOutput on the case").toBeTruthy();
  return m as MatchOutput;
};
const allItems = (m: MatchOutput) => [...m.requirements, ...m.strengths, ...m.gaps];
const SEA_REQ = "有跨境或海外市场经验优先";
const SEA_EVIDENCE = "参与东南亚站点的上线运营，负责英文活动页的文案和排期。";

describe("criterion 1: growth-zh's cross-border items", () => {
  it("no item quotes the title's 跨境电商 any more", () => {
    const m = prepared(GROWTH());
    for (const it of allItems(m)) expect(it.jdQuote, it.jdQuote).not.toContain("跨境电商");
  });
  it("exactly one requirement quotes 有跨境或海外市场经验优先: partial, with the Southeast Asia evidence and a note", () => {
    const m = prepared(GROWTH());
    const hits = m.requirements.filter((r) => r.jdQuote.includes(SEA_REQ));
    expect(hits).toHaveLength(1);
    const r = hits[0] as MatchOutput["requirements"][number];
    expect(r.status).toBe("partial");
    expect(norm(r.evidenceQuote ?? "")).toBe(norm(SEA_EVIDENCE));
    expect(r.note).toContain("东南亚");
    expect(r.note).toContain("跨境电商");
  });
  it("exactly one gap quotes that requirement", () => {
    const m = prepared(GROWTH());
    expect(m.gaps.filter((g) => g.jdQuote.includes(SEA_REQ))).toHaveLength(1);
  });
  it('no interview question, gap or other text says "没有跨境电商经验"', () => {
    const m = prepared(GROWTH());
    expect(JSON.stringify(m)).not.toContain("没有跨境电商经验");
    for (const q of m.interviewQuestions) expect(q.question + q.starPoints.join("")).not.toContain("没有跨境电商经验");
  });
  it("growth-zh has 4 evidence and 1 partial requirement", () => {
    const m = prepared(GROWTH());
    const n = (s: string) => m.requirements.filter((r) => r.status === s).length;
    expect([n("evidence"), n("partial"), n("missing")]).toEqual([4, 1, 0]);
  });
});

describe("criterion 2: every jdQuote comes from a duties or requirements line, never the title line", () => {
  for (const [name, get] of [["growth-zh", GROWTH], ["backend-en", BACKEND]] as const) {
    it(`${name}: no jdQuote lies within the first line of the job description`, () => {
      const c = get();
      const m = prepared(c);
      const titleLine = norm(c.jd.split("\n").find((l) => l.trim() !== "") ?? "");
      const rest = norm(c.jd.split("\n").slice(1).join("\n"));
      for (const it of allItems(m)) {
        const q = norm(it.jdQuote);
        expect(rest, `"${q}" is not in a line after the title`).toContain(q);
        // a quote that sits only in the title line (e.g. 跨境电商 in the brackets) is not allowed
        if (titleLine.includes(q)) expect(rest, `"${q}" also matches the title line`).toContain(q);
      }
    });
  }
});

describe("criterion 3: the states of the two examples", () => {
  it("growth-zh has no missing requirement and at least 1 partial", () => {
    const m = prepared(GROWTH());
    expect(m.requirements.filter((r) => r.status === "missing")).toHaveLength(0);
    expect(m.requirements.filter((r) => r.status === "partial").length).toBeGreaterThanOrEqual(1);
  });
  it("backend-en keeps its real missing requirement: observability (monitoring and alerting)", () => {
    const m = prepared(BACKEND());
    const missing = m.requirements.filter((r) => r.status === "missing");
    expect(missing.length).toBeGreaterThanOrEqual(1);
    expect(missing.some((r) => r.jdQuote.includes("observability"))).toBe(true);
    expect(m.requirements.some((r) => r.status === "partial")).toBe(true);
    expect(m.requirements.filter((r) => r.status === "evidence").length).toBeGreaterThanOrEqual(3);
  });
});

describe("criterion 4: checkMatch drops none of the items of either case", () => {
  for (const [name, get] of [["growth-zh", GROWTH], ["backend-en", BACKEND]] as const) {
    it(`${name}: dropped is 0 and every list keeps its length`, () => {
      const c = get();
      const m = prepared(c);
      const { kept, dropped } = checkMatch(c.original, c.jd, m);
      expect(dropped).toBe(0);
      expect(kept.requirements).toHaveLength(m.requirements.length);
      expect(kept.strengths).toHaveLength(m.strengths.length);
      expect(kept.gaps).toHaveLength(m.gaps.length);
    });
  }
});

// ---------------------------------------------------------------- criterion 5 (UI)
const tabs = () => within(main()).getAllByRole("tab");
const openTab = (lang: L) => fireEvent.click(tabs().find((x) => T[lang].tab.test(x.textContent ?? "")) as HTMLElement);
const panel = () => screen.getByRole("tabpanel");
const panelText = () => norm(panel().textContent ?? "");
const keyField = (lang: L) => within(main()).getByLabelText(TXT[lang].keyLabel) as HTMLInputElement;
const posts = (api: ReturnType<typeof scriptedApi>) => api.calls.filter((c) => c.url === API);

/** A real result made with a key, kept in the session; the page is then reloaded in a tab without a key. */
async function resultWithoutKey(lang: L) {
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
}
/** From the result: "Edit input and regenerate", then forward to step 4. */
function toStep4(lang: L) {
  fireEvent.click(within(main()).getByRole("button", { name: TXT[lang].editInput }));
  goNext();
  goNext();
  goNext();
}
/** From step 4 back to the result, on the match tab. */
function backToMatch(lang: L) {
  fireEvent.click(within(main()).getByRole("button", { name: DICT[lang]["flow.back"] as string }));
  openTab(lang);
}

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

for (const lang of ["en", "zh"] as const) {
  describe(`criterion 5: the key message clears once a key is set, ${lang}`, () => {
    it("it shows with no key and disappears when a key is entered, with no other click on Generate and no request", async () => {
      await resultWithoutKey(lang);
      const api = scriptedApi([() => sseText("{}")]);
      renderApp(lang);
      await resultView();
      openTab(lang);
      expect(panelText()).not.toContain(norm(T[lang].needKey));
      fireEvent.click(within(panel()).getByRole("button", { name: T[lang].gen }));
      const alert = await within(panel()).findByRole("alert");
      expect(norm(alert.textContent ?? "")).toContain(T[lang].needKey);
      toStep4(lang);
      fireEvent.change(keyField(lang), { target: { value: FAKE_KEY } });
      backToMatch(lang);
      expect(panelText()).not.toContain(norm(T[lang].needKey));
      expect(within(panel()).queryByRole("alert")).toBeNull();
      expect(within(panel()).getByRole("button", { name: T[lang].gen })).toBeTruthy();
      expect(posts(api)).toHaveLength(0);
    });

    it("the message stays while there is still no key", async () => {
      await resultWithoutKey(lang);
      scriptedApi([() => sseText("{}")]);
      renderApp(lang);
      await resultView();
      openTab(lang);
      fireEvent.click(within(panel()).getByRole("button", { name: T[lang].gen }));
      await within(panel()).findByRole("alert");
      toStep4(lang);
      backToMatch(lang);
      expect(norm(within(panel()).getByRole("alert").textContent ?? "")).toContain(T[lang].needKey);
    });

    it("another match error is not cleared when the key changes", async () => {
      const api = scriptedApi([() => apiOutput(validOutput()), () => sseText("not json"), () => sseText("{}")]);
      startFlow(lang, { jd: JD_MATCH });
      fireEvent.click(generateBtn(lang));
      await resultView();
      openTab(lang);
      fireEvent.click(within(panel()).getByRole("button", { name: T[lang].gen }));
      await waitFor(() => expect(within(main()).getByRole("alert")).toBeTruthy(), { timeout: 4000 });
      const before = norm(within(panel()).getByRole("alert").textContent ?? "");
      expect(before).not.toBe("");
      expect(before).not.toContain(T[lang].needKey);
      const calls = api.fetch.mock.calls.length;
      toStep4(lang);
      // with a key in memory only, step 4 shows the compact row; its Change button opens the key field
      fireEvent.click(within(screen.getByTestId("key-row")).getByRole("button", { name: TXT[lang].change }));
      fireEvent.change(keyField(lang), { target: { value: `${FAKE_KEY}-2` } });
      backToMatch(lang);
      expect(norm(within(panel()).getByRole("alert").textContent ?? "")).toBe(before);
      expect(api.fetch.mock.calls.length).toBe(calls);
    });
  });
}
