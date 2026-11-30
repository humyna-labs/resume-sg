// resume-sg#87 part A (src/styles/app.css, tokens.css): sized buttons, .btn-danger, A1 (the below-640px touch rule targets
// classes that exist on the result page and in a dialog footer) and A4 (.btn-sm takes its height from var(--btn-sm)).
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validOutput } from "../fixtures/tailor-flow.ts";
import { TXT, exportTrigger, generateResult, main, menuPdf, openExport, resetStores } from "./flow-helpers.tsx";
import type { L } from "./flow-helpers.tsx";

const css = readFileSync("src/styles/app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = readFileSync("src/styles/tokens.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Declarations of the first top-level rule whose selector list is exactly `sel`. */
function rule(sel: string): string {
  const re = new RegExp(`(?:^|\\})\\s*${sel.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`, "m");
  return re.exec(css)?.[1] ?? "";
}
const decl = (body: string, prop: string) => new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim() ?? "";

/** The inside of every `@media (max-width: 640px)` block, split into [selectors, declarations] rules. */
function rulesBelow640(): { selectors: string[]; body: string }[] {
  const out: { selectors: string[]; body: string }[] = [];
  const re = /@media[^{]*max-width:\s*640px[^{]*\{/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    let depth = 1;
    let i = re.lastIndex;
    const start = i;
    while (i < css.length && depth > 0) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      i++;
    }
    const inner = css.slice(start, i - 1);
    for (const r of inner.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ selectors: (r[1] as string).split(",").map((s) => s.trim()), body: r[2] as string });
  }
  return out;
}
const matches = (el: Element, sel: string) => {
  try {
    return el.matches(sel);
  } catch {
    return false;
  }
};

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

describe("A: button sizes", () => {
  it("the default .btn has its own height, padding, min-width and font", () => {
    const b = rule(".btn");
    expect(decl(b, "height") || decl(b, "min-height")).toMatch(/^(40px|var\(--[\w-]+\))$/);
    expect(decl(b, "padding").replace(/\s+/g, " ")).toMatch(/^0 20px$|^0 var\(--[\w-]+\)$/);
    expect(decl(b, "min-width")).toBe("88px");
    expect(decl(b, "font-weight") || decl(b, "font")).toMatch(/600/);
    expect(decl(b, "white-space") || "nowrap").toBe("nowrap");
  });
  it("A4: .btn-sm takes its height from var(--btn-sm), and tokens.css defines --btn-sm as 32px", () => {
    expect(decl(rule(".btn-sm"), "height")).toBe("var(--btn-sm)");
    expect(/--btn-sm\s*:\s*32px/.test(tokens)).toBe(true);
    expect(decl(rule(".btn-sm"), "padding").replace(/\s+/g, " ")).toBe("0 14px");
  });
  it(".btn-danger has the danger background from a token (#d70015 lives in tokens.css only)", () => {
    expect(/--danger\s*:\s*#d70015/i.test(tokens)).toBe(true);
    expect(rule(".btn-danger")).toMatch(/background[^;]*var\(--danger\)/);
    expect(css).not.toMatch(/#d70015/i);
  });
});

describe("A1: the below-640px touch rule", () => {
  it("there is a 640px media block that sets a 44px height or min-height", () => {
    expect(rulesBelow640().some((r) => /(min-)?height\s*:\s*44px/.test(r.body))).toBe(true);
  });
  for (const lang of ["en", "zh"] as const) {
    it(`its selectors match the result page action buttons and a dialog footer button, ${lang}`, async () => {
      await generateResult(lang, validOutput(), { outputLang: "English" });
      const touch = rulesBelow640().filter((r) => /(min-)?height\s*:\s*44px/.test(r.body));
      const hit = (el: Element) => touch.some((r) => r.selectors.some((s) => matches(el, s)));
      const l: L = lang;
      const edit = within(main()).getByRole("button", { name: TXT[l].editInput });
      const editResult = within(main()).getByRole("button", { name: TXT[l].editResult });
      const exp = exportTrigger(l);
      expect(hit(edit), "edit input").toBe(true);
      expect(hit(editResult), "edit result").toBe(true);
      expect(hit(exp), "export").toBe(true);
      openExport(l);
      fireEvent.click(menuPdf(l));
      const d = screen.getByRole("dialog");
      const foot = within(d).getAllByRole("button");
      expect(hit(foot[foot.length - 1] as Element), "dialog footer main").toBe(true);
      expect(hit(foot[foot.length - 2] as Element), "dialog footer cancel").toBe(true);
    });
  }
});
