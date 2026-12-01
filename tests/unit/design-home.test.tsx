import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App.tsx";
import en from "../../src/i18n/en.ts";
import zh from "../../src/i18n/zh.ts";

// Criterion 3 and 4 of #19: exact Home texts from the design reference, both languages.
// Class names are free; everything is found by role, tag and text. Synthetic sample only (Jamie Lin / 林嘉明).

type L = "en" | "zh";
const TAG = { en: "en-US", zh: "zh-CN" } as const;
const REPO = "https://github.com/humyna-labs/resume-sg";

const T = {
  zh: {
    start: "开始定制",
    trust: "免费 · 无需注册 · 我们不保存你的简历",
    trustPhone: "免费 · 无需注册 · 不保存你的简历",
    h1: "每个岗位，一份对口的简历。",
    h1Clauses: ["每个岗位，", "一份对口的简历。"],
    sub: "贴上职位描述，AI 按岗位要求改写你的简历。每一句都能在原简历里找到出处。",
    subClauses: ["贴上职位描述，AI 按岗位要求改写你的简历。", "每一句都能在原简历里找到出处。"],
    how: "了解工作原理 ›",
    example: "看个例子 ›",
    jdTag: "职位描述",
    jdT: "高级后端工程师 · 支付平台",
    jd: ["负责支付清算核心系统的设计与演进", "有高并发交易系统经验，熟悉 Kafka", "能带领小团队，推动工程质量"],
    marks: ["支付清算", "高并发", "Kafka"],
    cvTag: "定制后的简历",
    cvT: "林嘉明 · 高级后端工程师",
    cv: [
      "主导清算服务重构，日终批处理从 4 小时缩短到 35 分钟",
      "幂等支付接口峰值每秒 1,200 笔交易",
      "14 个服务迁移到 Kafka 事件架构，零停机",
    ],
    src: [/^出处：原简历 · 星河支付 第 2 条$/, /^出处：原简历 · 星河支付 第 1 条$/, /^出处：原简历 · 明川科技 第 1 条$/],
    bolds: ["清算服务", "Kafka"],
    note: "日期、数字和每一句的出处，都由代码和原简历逐条核对。",
    s1: "放心用的三个理由",
    s1l: "不注册，不收费，AI 也不替你编造经历。",
    f: [
      ["完全免费", "没有付费功能，也没有广告。AI 用你自己的 Anthropic key，用多少付多少，直接付给 Anthropic。"],
      ["数据留在你的浏览器", "我们没有后台服务器。简历只在你点 AI 生成时发给 Anthropic；名称表里的名字会先换成代号。"],
      ["每一句都有出处", "AI 只改写、调整顺序和翻译。代码逐条核对日期、数字和出处，对不上的标红，处理完才能导出。"],
    ],
    s2: "三步完成",
    s2l: "每个岗位一份简历，几分钟就够。",
    st: [
      ["放入原简历", "粘贴原简历全文，中文或英文都可以。"],
      ["贴上职位描述", "选中文或英文，再选定制方式：均衡、突出成果或转行。"],
      ["核对后导出", "看改动和标红项，选模板，导出 PDF 或 Markdown。"],
    ],
    band: "下一个岗位，从一份对口的简历开始。",
    foot: ["隐私", "MIT 许可证", "源代码", "联系我们"],
    footL: "JD2CV · 独立开源项目",
  },
  en: {
    start: "Start",
    trust: "Free · No sign-up · We don't keep your resume",
    trustPhone: "Free · No sign-up · We don't keep your resume",
    h1: "A resume for every job.",
    h1Clauses: ["A resume for every job."],
    sub: "Paste the job description. AI rewrites your resume for it, and every line traces back to what you wrote.",
    subClauses: ["Paste the job description. ", "AI rewrites your resume for it, and every line traces back to what you wrote."],
    how: "How it works ›",
    example: "See an example ›",
    jdTag: "Job description",
    jdT: "Senior Backend Engineer · Payments",
    jd: [
      "Own the design of the core settlement platform",
      "Experience with high-throughput systems and Kafka",
      "Lead a small team and raise engineering quality",
    ],
    marks: ["settlement", "high-throughput", "Kafka"],
    cvTag: "Tailored resume",
    cvT: "Jamie Lin · Senior Backend Engineer",
    cv: [
      "Led the settlement service redesign; end-of-day batch from 4 hours to 35 minutes",
      "Idempotent payment API handling 1,200 transactions per second at peak",
      "Moved 14 services to Kafka events with zero downtime",
    ],
    src: [/^Source: your resume · .+, line 2$/, /^Source: your resume · .+, line 1$/, /^Source: your resume · .+, line 1$/],
    bolds: ["settlement service", "Kafka"],
    note: "Dates, numbers and the source of every line are checked against your original, in code.",
    s1: "Three reasons to trust it",
    s1l: "No sign-up, no fee, and the AI doesn't invent your experience.",
    f: [
      ["Free", "No paid features and no ads. The AI runs on your own Anthropic key; you pay Anthropic only for what you use."],
      ["Your data stays in your browser", "We have no backend. Your resume goes to Anthropic only when you click an AI action, and names in your name table are replaced first."],
      ["Every line has a source", "The AI only rewrites, reorders and translates. Code checks dates, numbers and sources line by line; anything that doesn't match turns red and blocks export."],
    ],
    s2: "Three steps",
    s2l: "One resume per job, in minutes.",
    st: [
      ["Add your resume", "Paste your full resume, in Chinese or English."],
      ["Paste the job description", "Pick Chinese or English and a mode: Balanced, Results first or Career change."],
      ["Check and export", "Review the changes and red items, pick a template, export PDF or Markdown."],
    ],
    band: "Your next job starts with the right resume.",
    foot: ["Privacy", "MIT licence", "Source code", "Contact"],
    footL: "JD2CV · an independent open-source project",
  },
} as const;

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function setup(lang: L) {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(TAG[lang]);
  window.location.hash = "#/";
  return render(<App />);
}
const main = () => screen.getByRole("main");
const footer = () => screen.getAllByRole("contentinfo")[0] as HTMLElement;

/** Elements under root whose whole normalised text equals `text`. */
function withText(root: Element, text: string, selector = "*"): Element[] {
  return Array.from(root.querySelectorAll(selector)).filter((e) => norm(e.textContent) === text);
}
function expectText(root: Element, text: string, selector = "*") {
  expect(withText(root, text, selector).length, `missing element with text: ${text}`).toBeGreaterThan(0);
}
/** Largest ancestor of `el` (inside root) that does not contain any of the `others` texts. */
function cardOf(root: Element, el: Element, others: string[]): Element {
  let node = el;
  while (node.parentElement && node.parentElement !== root) {
    const p = node.parentElement;
    if (others.some((o) => norm(p.textContent).includes(o))) break;
    node = p;
  }
  return node;
}

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

for (const lang of ["en", "zh"] as const) {
  const c = T[lang];
  describe(`Home design-spec v1 texts, ${lang}`, () => {
    it("the old eyebrow is gone; the trust line follows the CTAs", () => {
      setup(lang);
      const m = main();
      const old = lang === "en" ? "We store nothing" : "不存你的任何数据";
      expect(norm(m.textContent)).not.toContain(old);
      expect(m.querySelector(".eyebrow")).toBeNull();
      const trust = within(m).getByTestId("home-trust");
      const dots = (x: string) => x.replace(/\s*·\s*/g, " · ").replace(/\s+/g, " ").trim();
      expect(dots(norm(trust.textContent))).toBe(dots(c.trust));
      const cta = within(m).getAllByRole("link", { name: c.start })[0] as HTMLElement;
      expect(cta.compareDocumentPosition(trust) & Node.DOCUMENT_POSITION_FOLLOWING, "trust line after the CTA").toBeTruthy();
      expect(within(m).getByTestId("home-hero").contains(trust)).toBe(true);
    });

    it("the h1 is the exact text, one span per clause", () => {
      setup(lang);
      const h1 = screen.getByRole("heading", { level: 1 });
      expect(norm(h1.textContent)).toBe(c.h1);
      const spans = Array.from(h1.querySelectorAll(":scope > span")).map((e) => norm(e.textContent));
      expect(spans.join(lang === "zh" ? "" : " ")).toBe(c.h1);
      if (lang === "zh") expect(spans).toEqual(c.h1Clauses.map(norm)); // 每个岗位，/ 一份对口的简历。
      for (const t of spans.slice(0, -1)) expect(t, "a clause ends at a clause mark").toMatch(/[，。,.]$/);
    });

    it("sub line (one span per clause), primary button to #/app, example text link to #/example", () => {
      setup(lang);
      const m = within(main());
      const sub = main().querySelector("p.sub") ?? withText(main(), c.sub, "p")[0];
      expect(sub, "the sub paragraph").toBeTruthy();
      expect(norm(sub?.textContent)).toBe(c.sub);
      const spans = Array.from(sub?.querySelectorAll(":scope > span") ?? []).map((e) => norm(e.textContent));
      // every clause (ending at ， 。 , or .) is its own span, so lines break only at those marks
      expect(spans.length).toBeGreaterThanOrEqual(c.subClauses.length);
      expect(spans.join(lang === "zh" ? "" : " ")).toBe(c.sub);
      for (const t of spans.slice(0, -1)) expect(t, "a clause ends at a clause mark").toMatch(/[，。,.]$/);
      const starts = m.getAllByRole("link", { name: c.start });
      expect(starts.length).toBeGreaterThanOrEqual(2); // hero and closing band
      for (const a of starts) expect(a.getAttribute("href")).toBe("#/app");
      expect(m.getByRole("link", { name: c.example }).getAttribute("href")).toBe("#/example");
      expect(m.getByRole("link", { name: c.how }).getAttribute("href")).toBe("#/how-it-works");
    });

    it("product shot: JD column before the tailored column, three ticks and three source lines, no AI arrow, no img", () => {
      setup(lang);
      const m = main();
      const shot = within(m).getByTestId("home-shot");
      expect(shot.closest("a"), "the shot is not a link").toBeNull();
      expect(shot.querySelector("a")).toBeNull();
      for (const x of [c.jdTag, c.jdT, c.cvTag, c.cvT]) expect(withText(shot, x).length, x).toBeGreaterThan(0);
      for (const x of c.jd) expectText(shot, x);
      for (const x of c.cv) expectText(shot, x); // each tailored line in its own element, apart from the source line
      expect(norm(m.textContent)).not.toContain("AI →");
      expect(m.querySelectorAll("img").length).toBe(0);
      const text = norm(shot.textContent);
      expect(text.indexOf(c.jdT)).toBeLessThan(text.indexOf(c.cvT));
      expect((shot.textContent ?? "").match(/✓/g)?.length ?? 0, "three green ticks").toBe(3);
      const srcs = Array.from(shot.querySelectorAll("*")).filter((e) => e.children.length === 0 && /^(出处|Source)/.test(norm(e.textContent)));
      expect(srcs.map((e) => norm(e.textContent))).toHaveLength(3);
      srcs.forEach((e, i) => expect(norm(e.textContent)).toMatch(c.src[i] as RegExp));
    });

    it("JD keywords are in mark elements, bold phrases in b elements, as React elements", () => {
      setup(lang);
      const marks = Array.from(main().querySelectorAll("mark")).map((e) => norm(e.textContent));
      expect(marks).toEqual([...c.marks]);
      const bolds = Array.from(main().querySelectorAll("b")).map((e) => norm(e.textContent));
      expect(bolds).toEqual([...c.bolds]);
      // no raw tag text leaked into the page
      expect(main().textContent ?? "").not.toMatch(/<\/?(span|mark|b)>/);
    });

    it("caption under the shot, with the how-it-works link in the same row", () => {
      setup(lang);
      const cap = withText(main(), c.note).at(-1) as Element;
      expect(cap, "caption element").toBeTruthy();
      const how = within(main()).getByRole("link", { name: c.how });
      expect(cap.parentElement?.contains(how)).toBe(true);
      expect(cap.contains(how)).toBe(false);
    });

    it("three reason tiles with icons, then the lead", () => {
      setup(lang);
      const m = main();
      expect(within(m).getByRole("heading", { level: 2, name: c.s1 })).toBeTruthy();
      expectText(m, c.s1l);
      const titles = c.f.map((f) => f[0]);
      c.f.forEach(([title, body], i) => {
        const h3 = within(m).getByRole("heading", { level: 3, name: title });
        const card = cardOf(m, h3, titles.filter((_, j) => j !== i));
        expect(norm(card.textContent)).toContain(body);
        expect(card.querySelector("svg"), `icon in card ${title}`).not.toBeNull();
      });
    });

    it("three step tiles numbered 01 to 03", () => {
      setup(lang);
      const m = main();
      expect(within(m).getByRole("heading", { level: 2, name: c.s2 })).toBeTruthy();
      expectText(m, c.s2l);
      const titles = c.st.map((s) => s[0]);
      c.st.forEach(([title, body], i) => {
        const h3 = within(m).getByRole("heading", { level: 3, name: title });
        const card = cardOf(m, h3, titles.filter((_, j) => j !== i));
        const text = norm(card.textContent);
        expect(text).toContain(body);
        expect(text.startsWith(`0${i + 1}`), `step numeral 0${i + 1} before the title`).toBe(true);
      });
    });

    it("closing band: the new closing line and a button to #/app", () => {
      setup(lang);
      const h2 = within(main()).getByRole("heading", { level: 2, name: c.band });
      const band = cardOf(main(), h2, [c.s2, c.s1]);
      const btn = within(band as HTMLElement).getByRole("link", { name: c.start });
      expect(btn.getAttribute("href")).toBe("#/app");
    });

    it("footer: project line left, four links right", () => {
      setup(lang);
      const f = within(footer());
      expect(norm(footer().textContent)).toContain(c.footL);
      expect(f.getByRole("link", { name: c.foot[0] }).getAttribute("href")).toBe("#/privacy");
      expect(norm(footer().textContent)).toContain(c.foot[1]);
      expect(f.getByRole("link", { name: c.foot[2] }).getAttribute("href")).toBe(REPO);
      expect(f.getByRole("link", { name: c.foot[3] }).getAttribute("href")).toBe("#/contact");
      const text = norm(footer().textContent);
      expect(text.indexOf(c.footL)).toBeLessThan(text.indexOf(c.foot[0]));
    });

    it("dictionaries: plain-string h1 and sub, phone trust line is its own key, old keys gone", () => {
      const d = (lang === "en" ? en : zh) as unknown as Record<string, unknown>;
      expect(d["home.h1"]).toBe(c.h1);
      expect(d["home.sub"]).toBe(c.sub);
      expect(Object.values(d)).toContain(c.trust);
      expect(Object.values(d)).toContain(c.trustPhone);
      for (const k of ["home.eyebrow.1", "home.eyebrow.2", "home.eyebrow.3", "home.badge", "home.arrow"]) expect(d[k], k).toBeUndefined();
    });

    it("exactly one h1 and no template leftovers; sample data is synthetic", () => {
      setup(lang);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(document.body.textContent ?? "").toContain(lang === "en" ? "Jamie Lin" : "林嘉明");
    });
  });
}
