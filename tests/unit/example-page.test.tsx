// resume-sg#20 (example page) criteria 3 to 5 (unit, both languages). Synthetic data only.
//
// Hooks the builder must provide (the issue names the texts, not the hooks):
//  - route `#/example` (and `#/app?sample=1` must still show the app page: the query is not part of the route);
//  - the case switcher: radios, tabs or buttons named with the exact case labels; the first case is shown first,
//    choosing the second label shows the second case (only the chosen case has to be in the DOM);
//  - data-testid="example-original" (the original resume), "example-chips" (mode and output language),
//    "example-pagecount" (page count of the tailored resume), "example-factcheck" (the runtime fact-check line);
//  - the tailored resume is the Classic template: an element [data-template="classic"] inside <main>;
//  - the JD key phrases are <mark> elements inside <main>.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App.tsx";
import { SAMPLE_CASES } from "../../src/examples/index.ts";

type L = "en" | "zh";
const TAG = { en: "en-US", zh: "zh-CN" } as const;
const LABEL1 = "英文 · 后端工程师 / English · Backend engineer";
const LABEL2 = "中文 · 增长运营 / Chinese · Growth operations";
const norm = (s: string | null | undefined) =>
  (s ?? "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

const T = {
  en: {
    nav: "Example",
    how: "How it works",
    h2: "See it work on an example",
    lead: "The people and companies are fictional. Your own result depends on your resume, the job description and the model you choose.",
    changed: "What changed",
    notIn: "Not in this version",
    clean: "Employers, titles, dates, degrees and numbers checked: nothing added",
    tryIt: "Try this example",
    start: "Start tailoring",
    honesty: "These examples were written by JD2CV to the product's rules to show the flow; they are not live model output.",
    heroExample: "See an example ›",
    heroHow: "How it works ›",
    jdT: "Senior Backend Engineer · Payments",
    cvT: "Jamie Lin · Senior Backend Engineer",
    badge: "Dates and numbers checked by code",
  },
  zh: {
    nav: "示例",
    how: "工作原理",
    h2: "看一个完整的例子",
    lead: "示例人物和公司都是虚构的。你自己的结果取决于你的简历、职位描述和所选模型。",
    changed: "改动清单",
    notIn: "本版未放入",
    clean: "公司、职位、日期、学历和数字已核对：没有新增内容",
    tryIt: "用这个例子试一试",
    start: "开始定制",
    honesty: "示例由 JD2CV 按产品规则编写，用来演示流程，不是模型的实时输出。",
    heroExample: "看个例子 ›",
    heroHow: "了解工作原理 ›",
    jdT: "高级后端工程师 · 支付平台",
    cvT: "林嘉明 · 高级后端工程师",
    badge: "日期和数字由代码核对",
  },
} as const;

const CASE = [
  {
    label: LABEL1,
    sample: "backend-en",
    marks: ["Java", "Kotlin", "payment", "settlement", "Kafka", "idempotent", "reliability", "mentoring", "AWS", "Kubernetes"],
    chips: { en: [/balanced/i, /english/i], zh: [/均衡/, /英文|English/] },
    name: "Jamie Lin",
    changed: "Headline",
    notIncluded: ["Organised the company hackathon for 60 participants.", "Wrote internal tools for log search."],
    orig: "Maintained the team's wiki and onboarding pages.",
  },
  {
    label: LABEL2,
    sample: "growth-zh",
    marks: ["用户增长", "首单转化", "拉新", "召回", "A/B 测试", "SQL", "跨境", "英语"],
    chips: { en: [/results-first/i, /chinese|中文/i], zh: [/突出成果/, /中文/] },
    name: "王小雨",
    changed: "求职意向",
    notIncluded: ["组织部门年会。", "整理用户反馈，每月输出反馈报告。"],
    orig: "负责公司公众号日常更新。",
  },
] as const;

function setup(hash: string, lang: L = "en") {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(TAG[lang]);
  window.location.hash = hash;
  return render(<App />);
}
const main = () => screen.getByRole("main");
const banner = () => screen.getAllByRole("banner")[0] as HTMLElement;
const tid = (id: string) => within(main()).getByTestId(id);
const textEl = (text: string): HTMLElement => {
  const hits = Array.from(main().querySelectorAll<HTMLElement>("*")).filter((e) => norm(e.textContent) === norm(text));
  const hit = hits.at(-1); // deepest element carrying exactly this text
  if (!hit) throw new Error(`no element with text: ${text}`);
  return hit;
};
const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
function choose(label: string) {
  const sw = within(main());
  const el =
    sw.queryAllByRole("radio").find((e) => norm(e.textContent) === norm(label)) ??
    sw.queryAllByRole("tab").find((e) => norm(e.textContent) === norm(label)) ??
    sw.queryAllByRole("button").find((e) => norm(e.textContent) === norm(label));
  if (!el) throw new Error(`no switcher control named ${label}`);
  fireEvent.click(el);
}

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

for (const lang of ["en", "zh"] as const) {
  const t = T[lang];
  describe(`navigation, ${lang}`, () => {
    it("desktop: the Example text link is in the header before How it works and goes to #/example", () => {
      setup("#/", lang);
      const links = within(banner()).getAllByRole("link");
      const i = links.findIndex((a) => norm(a.textContent) === t.nav);
      const j = links.findIndex((a) => norm(a.textContent) === t.how);
      expect(i, "no Example link in the header").toBeGreaterThan(-1);
      expect(links[i]?.getAttribute("href")).toBe("#/example");
      expect(i).toBeLessThan(j);
    });
    it("phone: the menu sheet holds the Example link", () => {
      setup("#/", lang);
      fireEvent.click(banner().querySelector('button[aria-controls="nav-sheet"]') as HTMLElement);
      const sheet = banner().querySelector("#nav-sheet") as HTMLElement;
      const a = within(sheet).getAllByRole("link").find((x) => norm(x.textContent) === t.nav);
      expect(a?.getAttribute("href")).toBe("#/example");
    });
    it("#/app?sample=1 still shows the app page (the query is not part of the route)", () => {
      setup("#/app?sample=1", lang);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(lang === "en" ? "Tailor your resume" : "定制你的简历");
    });
  });

  describe(`page #/example, ${lang}`, () => {
    it("one h1, then the header block with the exact h2 and lead", () => {
      setup("#/example", lang);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      const h2 = within(main()).getByRole("heading", { level: 2, name: t.h2 });
      expect(norm(h2.textContent)).toBe(t.h2);
      const lead = textEl(t.lead);
      expect(before(h2, lead)).toBe(true);
    });

    it("the switcher offers the two exact labels; the first case is shown, the second after choosing it", () => {
      setup("#/example", lang);
      const sw = within(main());
      const named = (l: string) =>
        [...sw.queryAllByRole("radio"), ...sw.queryAllByRole("tab"), ...sw.queryAllByRole("button")].filter((e) => norm(e.textContent) === norm(l));
      expect(named(LABEL1).length).toBe(1);
      expect(named(LABEL2).length).toBe(1);
      expect(main().textContent).toContain(CASE[0].name);
      choose(LABEL2);
      expect(main().textContent).toContain(CASE[1].name);
    });

    SAMPLE_CASES.forEach((c, k) => {
      const cs = CASE[k] as (typeof CASE)[number];
      describe(`case ${k + 1}`, () => {
        const open = () => {
          setup("#/example", lang);
          if (k === 1) choose(LABEL2);
        };
        it("the JD shows each listed key phrase in a mark", () => {
          open();
          const marks = Array.from(main().querySelectorAll("mark")).map((m) => norm(m.textContent).toLowerCase());
          for (const p of cs.marks) expect(marks, p).toContain(p.toLowerCase());
          expect(main().textContent).toContain(c.jd.split("\n")[0]);
        });
        it("the original resume, the chips, the tailored resume with Classic and its page count", () => {
          open();
          const orig = tid("example-original");
          expect(norm(orig.textContent)).toContain(norm(cs.orig));
          expect(norm(orig.textContent)).toContain(cs.name);
          const chips = norm(tid("example-chips").textContent);
          for (const re of cs.chips[lang]) expect(chips).toMatch(re);
          const tpl = main().querySelector('[data-template="classic"]') as HTMLElement | null;
          expect(tpl, "no Classic template on the page").not.toBeNull();
          expect(tpl?.textContent).toContain(cs.name);
          expect(tid("example-pagecount").textContent).toMatch(/1/);
        });
        it("What changed lists the case's lines; Not in this version lists notIncluded", () => {
          open();
          const ch = textEl(t.changed);
          const ni = textEl(t.notIn);
          expect(before(ch, ni)).toBe(true);
          const mid = (from: Element, to: Element) => {
            const all = norm(main().textContent);
            return all.slice(all.indexOf(norm(from.textContent)), all.lastIndexOf(norm(to.textContent)));
          };
          const chText = mid(ch, ni);
          for (const x of c.output.changes) expect(chText).toContain(norm(x.what));
          expect(chText).toContain(cs.changed);
          const tail = norm(main().textContent).slice(norm(main().textContent).lastIndexOf(norm(ni.textContent)));
          for (const s of cs.notIncluded) expect(tail).toContain(norm(s));
        });
        it("the fact-check line is computed from the fixture and reads the clean sentence", () => {
          open();
          expect(norm(tid("example-factcheck").textContent)).toContain(t.clean);
        });
        it("in order: JD, original, chips, tailored resume, What changed, Not in this version, fact-check, buttons, honesty line", () => {
          open();
          const mark = main().querySelector("mark") as HTMLElement;
          const seq: Node[] = [
            mark,
            tid("example-original"),
            tid("example-chips"),
            main().querySelector('[data-template="classic"]') as HTMLElement,
            textEl(t.changed),
            textEl(t.notIn),
            tid("example-factcheck"),
            within(main()).getByRole("link", { name: t.tryIt }),
            within(main()).getByRole("link", { name: t.start }),
            textEl(t.honesty),
          ];
          for (let i = 1; i < seq.length; i++) expect(before(seq[i - 1] as Node, seq[i] as Node), `element ${i} follows element ${i - 1}`).toBe(true);
        });
        it("buttons: Try this example opens the app with this case, Start tailoring opens the app", () => {
          open();
          expect(within(main()).getByRole("link", { name: t.tryIt }).getAttribute("href")).toBe(`#/app?sample=${cs.sample}`);
          expect(within(main()).getByRole("link", { name: t.start }).getAttribute("href")).toBe("#/app");
        });
      });
    });

    it("the honesty line is shown once, with the exact text", () => {
      setup("#/example", lang);
      expect(within(main()).getAllByText((_, e) => norm(e?.textContent) === norm(t.honesty) && e?.children.length === 0)).toHaveLength(1);
    });
  });

  describe(`Home, ${lang}`, () => {
    it("the hero ghost button is See an example › and links to #/example; How it works › is a text link under the visual", () => {
      setup("#/", lang);
      const m = within(main());
      const ex = m.getByRole("link", { name: t.heroExample });
      expect(ex.getAttribute("href")).toBe("#/example");
      expect(ex.className).toMatch(/btn/);
      const how = m.getByRole("link", { name: t.heroHow });
      expect(how.getAttribute("href")).toBe("#/how-it-works");
      expect(how.className).not.toMatch(/btn-(ghost|primary|secondary)/);
      expect(ex.parentElement?.contains(how)).toBe(false);
      const badge = textEl(t.badge);
      expect(before(badge, how), "How it works › comes after the hero visual").toBe(true);
    });
    it("the two hero visual cards link to #/example", () => {
      setup("#/", lang);
      for (const s of [t.jdT, t.cvT]) {
        const a = textEl(s).closest("a");
        expect(a, `no link around the card of ${s}`).not.toBeNull();
        expect(a?.getAttribute("href")).toBe("#/example");
      }
    });
  });
}
