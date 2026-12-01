import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// resume-sg#102 (brief v12 section 1 and the operator notes): the new colours are tokens, the old illustrations are gone.
const css = (name: string) => readFileSync(["src", "styles", name].join("/"), "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");

describe("resume-sg#102: tokens for the new colours", () => {
  it("tokens.css defines #c7c7cc and #fafcff as custom properties", () => {
    const t = strip(css("tokens.css"));
    expect(t).toMatch(/--[a-z0-9-]+\s*:\s*#c7c7cc\b/i);
    expect(t).toMatch(/--[a-z0-9-]+\s*:\s*#fafcff\b/i);
  });
  it("app.css uses them through var(--...), never as literals", () => {
    const a = strip(css("app.css"));
    expect(a).not.toMatch(/#c7c7cc\b/i);
    expect(a).not.toMatch(/#fafcff\b/i);
  });
  it("app.css has rules for the page: the 820 px list and the 56 px heading, and no old illustration rule", () => {
    const a = strip(css("app.css"));
    expect(a).toMatch(/820px/);
    expect(a).toMatch(/56px/);
    expect(a).not.toMatch(/\.how-illustration/);
  });
  it("the two illustration files are deleted", () => {
    for (const l of ["zh", "en"])
      expect(existsSync(["src", "assets", "illustrations", `how-it-works-${l}.svg`].join("/"))).toBe(false);
  });
});
