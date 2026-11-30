// resume-sg#89 (ui-example-page): style and source conventions of the example page. Read from the files, no browser.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8");
const css = (f: string) => read(`src/styles/${f}`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");

describe("ui-example-page: tokens and CSS conventions", () => {
  it("the purples #f3e8ff and #6b21a8 are tokens in tokens.css (the D convention)", () => {
    const tokens = css("tokens.css").toLowerCase();
    expect(tokens).toContain("#f3e8ff");
    expect(tokens).toContain("#6b21a8");
  });
  it("the sticky example bar and the phone bottom bar are styled in app.css (sticky, safe-area padding, 640 px block)", () => {
    const app = css("app.css");
    const block = (edge: string) => new RegExp(`\\{[^{}]*position: sticky[^{}]*${edge}: 0[^{}]*\\}|\\{[^{}]*${edge}: 0[^{}]*position: sticky[^{}]*\\}`);
    expect(app).toMatch(block("top"));
    expect(app).toMatch(block("bottom"));
    expect(app).toContain("env(safe-area-inset-bottom");
    expect(app).toContain("(max-width: 640px)");
    expect(app).not.toContain("(max-width: 639");
  });
  it("no zoom on the paper wrapper: today's example zoom does not carry over", () => {
    expect(css("app.css")).not.toMatch(/(^|[;{ ])zoom\s*:/);
    expect(read("src/pages/ExamplePage.tsx")).not.toMatch(/zoom/);
  });
  it("the example page has no <details> toggle, no sr-only h1 and no window.confirm", () => {
    const src = read("src/pages/ExamplePage.tsx");
    expect(src).not.toMatch(/<details/);
    expect(src).not.toMatch(/sr-only/);
    expect(src).not.toMatch(/window\.confirm|\bconfirm\(/);
  });
  it("the paper label is not in the templates and not hard-wired into them", () => {
    const tpl = read("src/templates/index.ts");
    expect(tpl).not.toMatch(/example-paper-label/);
  });
});
