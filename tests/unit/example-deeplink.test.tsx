// resume-sg#73 (example deep link) criteria 1 to 6 (unit, both ids, both languages). Synthetic data, fake fetch only.
//
// Hooks: the wizard hooks of tests/unit/flow-helpers.tsx, as in tests/unit/sample-mode.test.tsx. The loader reads
// `sample=<id>` from the address on the app page, loads the case like "Try an example" (the shell's alertdialog
// "Replace your text with the example?" when a textarea has text, #87), then removes `sample` from the address with history.replaceState. It never generates.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App.tsx";
import { parseRoute } from "../../src/app/route.ts";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import {
  TAG,
  control,
  generateBtn,
  goNext,
  isSelected,
  jdBox,
  main,
  resetStores,
  resumeBox,
  typeInto,
} from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const IDS = ["backend-en", "growth-zh"] as const;
const OUT_LANG = { en: "English", zh: "中文" } as const;
const MODES = {
  en: [/^balanced$/i, /^results-first$/i],
  zh: [/^均衡$/, /^突出成果$/],
} as const;
const SLOT = "jd2cv.session";
/** #87: the replace-with-sample question on the shell (it replaces window.confirm). */
const ASK = {
  en: { title: "Replace your text with the example?", keep: "Keep my text", use: "Use example" },
  zh: { title: "用示例替换现在的内容？", keep: "保留我的内容", use: "换成示例" },
} as const;
const OWN_RESUME = "My own resume text.";
const OWN_JD = "My own job description.";
interface Case {
  id: string;
  original: string;
  jd: string;
  mode: string;
  lang: string;
}
const caseById = (id: string): Case => {
  const c = (SAMPLE_CASES as unknown as Case[]).find((x) => x.id === id);
  if (!c) throw new Error(`no case with id ${id}`);
  return c;
};

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetStores();
  fetchSpy = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

function open(lang: L, hash: string) {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(TAG[lang]);
  window.location.hash = hash;
  return render(<App />);
}
/** Put the user's own text in both textareas, keep the saved session, unmount, then open `hash` as a fresh page load. */
async function openWithOwnText(lang: L, hash: string) {
  open(lang, "#/app");
  typeInto(resumeBox(lang), OWN_RESUME);
  goNext();
  typeInto(jdBox(lang), OWN_JD);
  const raw = await vi.waitFor(() => {
    const r = sessionStorage.getItem(SLOT);
    if (!r || !r.includes(OWN_JD)) throw new Error("session not saved yet");
    return r;
  });
  cleanup();
  // The saved session sits on step 2; put it back on step 1 so the page opens on the resume box, with both texts kept.
  const saved = JSON.parse(raw) as Record<string, unknown>;
  saved.step = 1;
  sessionStorage.setItem(SLOT, JSON.stringify(saved));
  open(lang, hash);
}
const hasSample = () => /sample/i.test(window.location.hash) || /sample=/i.test(window.location.search);

describe("criterion 1: route", () => {
  it("#/app?sample=<id> is the app route; the query does not change it", () => {
    for (const h of ["#/app?sample=backend-en", "#/app?sample=growth-zh", "#/app?sample=x", "#/app?sample=1"]) {
      expect(parseRoute(h), h).toBe("app");
    }
    expect(parseRoute("#/example?sample=backend-en")).toBe("example");
  });
});

for (const lang of ["en", "zh"] as const) {
  describe(`criteria 2 and 5: the two case ids, ${lang}`, () => {
    it("the example module's case ids are backend-en and growth-zh", () => {
      expect((SAMPLE_CASES as unknown as Case[]).map((c) => c.id)).toEqual([...IDS]);
    });
    for (const id of IDS) {
      it(`#/app?sample=${id} loads that case on step 1, then the address loses sample`, () => {
        const sc = caseById(id);
        const replace = vi.spyOn(window.history, "replaceState");
        open(lang, `#/app?sample=${id}`);
        expect(resumeBox(lang).value).toBe(sc.original);
        goNext();
        expect(jdBox(lang).value).toBe(sc.jd);
        goNext();
        const modeIdx = sc.mode === "balanced" ? 0 : 1;
        expect(isSelected(control(MODES[lang][modeIdx] as RegExp))).toBe(true);
        expect(isSelected(control(MODES[lang][1 - modeIdx] as RegExp))).toBe(false);
        expect(isSelected(control(OUT_LANG[sc.lang as "en" | "zh"]))).toBe(true);
        expect(replace).toHaveBeenCalled();
        expect(hasSample()).toBe(false);
        expect(window.location.hash.startsWith("#/app")).toBe(true);
        expect(fetchSpy).not.toHaveBeenCalled();
      });
      it(`#/app?sample=${id} never generates on its own`, () => {
        open(lang, `#/app?sample=${id}`);
        expect(resumeBox(lang).value).toBe(caseById(id).original);
        expect(screen.queryByTestId("tailor-result")).toBeNull();
        goNext();
        goNext();
        goNext();
        expect(generateBtn(lang)).toBeTruthy();
        expect(screen.queryByTestId("tailor-result")).toBeNull();
        expect(fetchSpy).not.toHaveBeenCalled();
      });
    }
  });

  describe(`criteria 3 and 5: unknown id, ${lang}`, () => {
    for (const bad of ["x", "1", "2", "", "BACKEND-EN", "backend-en,growth-zh"]) {
      it(`#/app?sample=${bad} opens the app as usual: nothing loaded, no error, address cleaned`, () => {
        const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
        open(lang, `#/app?sample=${encodeURIComponent(bad)}`);
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(lang === "en" ? "Tailor your resume" : "定制你的简历");
        expect(resumeBox(lang).value).toBe("");
        // Step 1's Next is disabled while the resume is empty: type a marker first, then check the JD box is empty.
        typeInto(resumeBox(lang), "marker");
        goNext();
        expect(jdBox(lang).value).toBe("");
        expect(within(main()).queryAllByRole("alert")).toHaveLength(0);
        expect(screen.queryByRole("alertdialog")).toBeNull(); // no dialog is open
        expect(err).not.toHaveBeenCalled();
        expect(hasSample()).toBe(false);
        expect(fetchSpy).not.toHaveBeenCalled();
      });
    }
    it("an unknown id with the user's own text keeps it and does not ask", async () => {
      await openWithOwnText(lang, "#/app?sample=x");
      expect(resumeBox(lang).value).toBe(OWN_RESUME);
      expect(screen.queryByRole("alertdialog")).toBeNull(); // no dialog is open
      expect(hasSample()).toBe(false);
    });
  });

  describe(`criteria 4 and 5: text already in a textarea, ${lang}`, () => {
    it("Keep my text keeps the user's own text, and the address loses sample", async () => {
      await openWithOwnText(lang, "#/app?sample=backend-en");
      const d = await screen.findByRole("alertdialog"); // #87: the shell, opened from a mount effect
      expect(within(d).getByRole("heading", { name: ASK[lang].title })).toBeTruthy();
      fireEvent.click(within(d).getByRole("button", { name: ASK[lang].keep }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(resumeBox(lang).value).toBe(OWN_RESUME);
      goNext();
      expect(jdBox(lang).value).toBe(OWN_JD);
      expect(hasSample()).toBe(false);
      expect(screen.queryByTestId("tailor-result")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
    it("Use example loads the case over both texts, and the address loses sample", async () => {
      await openWithOwnText(lang, "#/app?sample=growth-zh");
      fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: ASK[lang].use }));
      const sc = caseById("growth-zh");
      expect(resumeBox(lang).value).toBe(sc.original);
      goNext();
      expect(jdBox(lang).value).toBe(sc.jd);
      expect(hasSample()).toBe(false);
      expect(screen.queryByTestId("tailor-result")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
    it("a reload after Keep my text neither asks nor loads", async () => {
      await openWithOwnText(lang, "#/app?sample=backend-en");
      fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: ASK[lang].keep }));
      const hashAfter = window.location.hash || "#/app";
      expect(hashAfter).not.toMatch(/sample/i);
      const saved = JSON.parse(sessionStorage.getItem(SLOT) as string) as Record<string, unknown>;
      saved.step = 1;
      cleanup();
      sessionStorage.setItem(SLOT, JSON.stringify(saved));
      open(lang, hashAfter);
      // The autosave is debounced, so the restored step may be 1 or 2: check only that the case was not loaded and no second prompt.
      expect(screen.queryByRole("alertdialog")).toBeNull(); // no second question
      const values = [...document.querySelectorAll("textarea")].map((t) => t.value);
      expect(values).toContain(OWN_RESUME);
      expect(values).not.toContain(caseById("backend-en").original);
      expect(values).not.toContain(caseById("backend-en").jd);
    });
  });
}

describe("criterion 6: the example page links each case by its own id", () => {
  for (const lang of ["en", "zh"] as const) {
    it(`Try this example links to #/app?sample=<id> for each case, ${lang}`, async () => {
      const name = { en: "Try this example", zh: "用这个例子试一试" }[lang];
      const label2 = { en: "Chinese · Growth", zh: "中文 · 增长运营" }[lang];
      open(lang, "#/example");
      // #89: the link and the case radiogroup are in the sticky example bar
      const bar = screen.getByTestId("example-bar");
      const href = () => within(bar).getByRole("link", { name }).getAttribute("href");
      expect(href()).toBe("#/app?sample=backend-en");
      const second = within(bar)
        .getAllByRole("radio")
        .find((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim() === label2) as HTMLElement;
      second.click();
      await vi.waitFor(() => expect(href()).toBe("#/app?sample=growth-zh"));
    });
  }
});
