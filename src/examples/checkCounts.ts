// The check counts of the example page (brief v10.1 E): how many fields of each kind the fact check looked at and how many
// of them it found in the original. Pure; the numbers come from the same factCheck run, never from fixed text.
import { extractNumbers, factCheck, normalise } from "../ai/factCheck.ts";
import type { OutputLang } from "../ai/tailor.ts";
import type { TailorOutput } from "../ai/types.ts";

export type CheckKind = "entries" | "numbers" | "dates" | "orgs";
export type CheckCounts = Record<CheckKind, { found: number; checked: number }>;

const filled = (s: string): boolean => normalise(s) !== "";

export function checkCounts(original: string, output: TailorOutput, opts: { outputLang: OutputLang }): CheckCounts {
  const findings = factCheck(original, output, { outputLang: opts.outputLang });
  const r = output.resume;

  const entryWhere = new Set<string>();
  r.experience.forEach((_, i) => entryWhere.add(`experience[${i}]`));
  r.projects.forEach((_, i) => entryWhere.add(`projects[${i}]`));
  const entryBad = new Set(findings.filter((f) => f.level === "red" && f.kind === "source" && entryWhere.has(f.where)).map((f) => f.where));

  const texts = [r.summary, ...r.experience.flatMap((e) => e.bullets.map((b) => b.text)), ...r.projects.flatMap((p) => p.bullets.map((b) => b.text))];
  const numbersChecked = texts.reduce((n, s) => n + extractNumbers(s).length, 0);
  const numbersBad = findings.filter((f) => f.kind === "number").length;

  const dates = [...r.experience, ...r.projects, ...r.education].flatMap((e) => [e.start, e.end]).filter(filled);
  const datesBad = findings.filter((f) => f.kind === "date" || (f.kind === "unsourced" && /\.(start|end)$/.test(f.where))).length;

  const orgs = [...r.experience.map((e) => e.company), ...r.education.map((e) => e.school)].filter(filled);
  const orgsBad = findings.filter((f) => (f.kind === "unsourced" || f.kind === "name") && /\.(company|school)$/.test(f.where)).length;

  const make = (checked: number, bad: number) => ({ checked, found: Math.max(0, checked - bad) });
  return {
    entries: make(entryWhere.size, entryBad.size),
    numbers: make(numbersChecked, numbersBad),
    dates: make(dates.length, datesBad),
    orgs: make(orgs.length, orgsBad),
  };
}
