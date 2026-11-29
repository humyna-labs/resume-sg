// resume-sg#84 criteria 10 and 11 (owner, third and fifth messages): no test compares the branch with origin/main to
// forbid changes to a folder (scope is the path guard's job), and tests/ holds only tests, fixtures and
// test helpers (.ts, .tsx, .json): no temporary files or scripts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe("criterion 11: files under tests/", () => {
  it("only .ts, .tsx and .json files, none named like a scratch file", () => {
    const bad = walk("tests").filter((f) => !/\.(ts|tsx|json)$/.test(f) || /(^|\/)tmp[_-]/i.test(f) || /\.(py|sh|bak|orig|log)$/.test(f));
    expect(bad).toEqual([]);
  });
  it("no screenshots or archives under tests/", () => {
    expect(walk("tests").filter((f) => /\.(png|jpe?g|webm|zip)$/.test(f))).toEqual([]);
  });
});

describe("criterion 10: no folder scope test", () => {
  const DIFF = ["git", "diff"].join(" ");
  const FOLDER = /src\/(security|templates)|public\/_headers|\(public\|/;
  it("no test file compares the branch with origin/main and names a protected folder", () => {
    const offenders = walk("tests")
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith("tests-folder-hygiene.test.ts"))
      .filter((f) => {
        const t = readFileSync(f, "utf8");
        return t.includes(DIFF) && FOLDER.test(t);
      });
    expect(offenders).toEqual([]);
  });
  it("the dependency checks stay", () => {
    for (const f of ["tests/unit/match-scope.test.ts", "tests/unit/pdf-guide.test.tsx", "tests/unit/example-fixtures.test.ts", "tests/unit/template-preview.test.tsx"]) {
      expect(readFileSync(f, "utf8"), f).toContain("origin/main:package.json");
    }
  });
});
