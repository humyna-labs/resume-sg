// Shared helpers of the #/example tests (resume-sg#89, ui-example-page, brief v10.1 part E). Synthetic data only.
//
// Hooks the builder must provide on `#/example` (the issue names texts and layout, not the hooks):
//  - data-testid="example-bar": the sticky bar under the nav. It holds data-testid="example-pill" ("◆ 示例" / "◆ Example"),
//    the honesty line, a radiogroup with the two case labels (radios, the first checked), a link "开始定制" (#/app) and
//    a link "用这个例子试一试" (#/app?sample=<id> of the selected case). Below 640 px the radiogroup may sit outside the bar.
//  - exactly one h1 in the page: the centred title; the lead is the next paragraph.
//  - the stepper is the tailor page's: data-testid="wizard-progress" with five <li data-step="1".."5" data-state=...>,
//    all five done at first: step 5 data-state="current" (aria-current="step"), steps 1 to 4 "done" and holding a button.
//    A data-testid="example-stepper-pill" ("示例" / "Example") sits inside it. Clicking a done step shows that step.
//  - data-testid="example-step-panel" with data-step="<n>" holds the shown step:
//      1 data-testid="example-original" (read only), 2 the job description with <mark> key phrases,
//      3 data-testid="example-chips" (template, language and mode as static text), 4 the text "示例结果（未调用 AI）",
//      5 the result layout of #88: data-testid="result-header" (h2 "示例结果" / "Example result", a data-testid=
//        "example-meta-tag" with "示例结果（未调用 AI）", no buttons), the document pane with the template switch,
//        data-testid="example-pagecount", data-print-root holding article[data-template], a data-testid="example-paper-label"
//        outside the print root ("示例" / "Example"), and data-testid="inspector" with tabs 核对 / 改动 / 未放入 / 匹配.
//  - the 核对 tabpanel: data-testid="example-factcheck" with data-tone="green" (nothing open: the line "每一条都在原简历里找到了"
//    in zh) or "red" (a red summary and the finding cards, [data-finding-id], with NO buttons inside them);
//    data-testid="example-count-entries|numbers|dates|orgs" reading "found / checked" (labels 经历条目, 数字, 日期, 公司和学校);
//    data-testid="example-count-note" (zh: "这些是对这份示例当场跑出来的核对结果，不是写死的。").
//  - the counts come from `checkCounts` of src/examples/checkCounts.ts (see example-check-counts.test.ts).
//  - below 640 px (window.matchMedia): data-testid="example-bottom-bar" with the primary link "用这个例子试一试" and the plain
//    link "开始定制自己的简历" (#/app), and the tabs 简历 / 核对 / 改动 / 更多; at 1440 px none of these exist.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { App } from "../../src/App.tsx";

export type L = "en" | "zh";
export const LANGS = ["en", "zh"] as const;
export const TAG = { en: "en-US", zh: "zh-CN" } as const;
export const norm = (s: string | null | undefined) =>
  (s ?? "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

export const T = {
  en: {
    pill: "◆ Example",
    honesty: "Made-up resume and job ad · no AI call · the checks below ran live on this page",
    labels: ["English · Backend engineer", "Chinese · Growth"],
    start: "Start tailoring",
    tryIt: "Try this example",
    title: "See a full example",
    lead: "From your resume to the tailored result, every step is the same as when you use it. Click a step above to see what was filled in.",
    steps: ["Your resume", "Job description", "Template & mode", "Generate", "Result"],
    stepPill: "Example",
    header: "Example result",
    tag: "Example result (no AI call)",
    tabs: ["Check", "Changes", "Not included", "Match"],
    phoneTabs: ["Resume", "Check", "Changes", "More"],
    changesTab: /^Changes/,
    notInTab: /^Not included/,
    checkTab: /^Check/,
    matchTab: /^Match/,
    tpl: ["Classic", "Modern"],
    paperLabel: "Example",
  },
  zh: {
    pill: "◆ 示例",
    honesty: "虚构的简历和职位描述 · 没有调用 AI · 核对结果是当场真实算出来的",
    labels: ["英文 · 后端工程师", "中文 · 增长运营"],
    start: "开始定制",
    tryIt: "用这个例子试一试",
    title: "看一个完整的例子",
    lead: "从原简历到定制结果，每一步都和你自己用时一样。点上面的步骤可以看每一步填了什么。",
    steps: ["你的简历", "职位描述", "模板与方式", "生成", "结果"],
    stepPill: "示例",
    header: "示例结果",
    tag: "示例结果（未调用 AI）",
    tabs: ["核对", "改动", "未放入", "匹配"],
    phoneTabs: ["简历", "核对", "改动", "更多"],
    changesTab: /^改动/,
    notInTab: /^未放入/,
    checkTab: /^核对/,
    matchTab: /^匹配/,
    tpl: ["经典", "清新"],
    paperLabel: "示例",
    phoneNote: "虚构数据 · 没有调用 AI",
    bottomStart: "开始定制自己的简历",
    ok: "每一条都在原简历里找到了",
    countNote: "这些是对这份示例当场跑出来的核对结果，不是写死的。",
    kinds: ["经历条目", "数字", "日期", "公司和学校"],
  },
} as const;

export const KINDS = ["entries", "numbers", "dates", "orgs"] as const;
export type Kind = (typeof KINDS)[number];

/** A matchMedia emulator for (min|max)-width queries at `width`. */
export function viewport(width: number) {
  const matches = (q: string) => {
    const parts = [...q.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)];
    if (parts.length === 0) return false;
    return parts.every((m) => (m[1] === "min" ? width >= Number(m[2]) : width <= Number(m[2])));
  };
  vi.stubGlobal("matchMedia", (q: string) => ({
    media: q,
    get matches() {
      return matches(q);
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  }));
}

export function setup(hash: string, lang: L = "en") {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(TAG[lang]);
  window.location.hash = hash;
  return render(<App />);
}

export function cleanPageHooks() {
  beforeEach(() => {
    window.location.hash = "";
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
}

export const main = () => screen.getByRole("main");
export const bar = () => screen.getByTestId("example-bar");
export const panel = () => screen.getByTestId("example-step-panel");
export const nodes = () => Array.from(screen.getByTestId("wizard-progress").querySelectorAll<HTMLElement>("li[data-step]"));
export const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

/** Click a radio of the case radiogroup (in the bar) by its exact label. */
export function choose(label: string) {
  const el = within(bar())
    .getAllByRole("radio")
    .find((e) => norm(e.textContent) === norm(label));
  if (!el) throw new Error(`no case radio named ${label} in the example bar`);
  fireEvent.click(el);
}

/** Show step n: click its button (the shown step has none, or is already it). */
export function goStep(n: number) {
  const li = nodes()[n - 1] as HTMLElement;
  if (li.dataset.state !== "current") fireEvent.click(within(li).getByRole("button"));
  if (panel().getAttribute("data-step") !== String(n)) throw new Error(`step ${n} is not shown`);
}

export const countText = (k: Kind) => norm(screen.getByTestId(`example-count-${k}`).textContent);
export function countOf(k: Kind): { found: number; checked: number } {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(countText(k));
  if (!m) throw new Error(`count ${k} does not read "found / checked": ${countText(k)}`);
  return { found: Number(m[1]), checked: Number(m[2]) };
}
