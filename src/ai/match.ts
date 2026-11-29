// The match analysis call: request builder, hand-written validator, pure quote check, one retry.
import { callAnthropic } from "./anthropic.ts";
import { fenceInputs, retryText } from "./fence.ts";
import { assertMasked, hasTokenLike, maskInputs, unmaskOutput } from "./mask.ts";
import type { MaskResult, MaskRow } from "./mask.ts";
import promptRaw from "./prompts/match.txt?raw";
import { OutputProblemsError, problemPathList } from "./problems.ts";
import type { Problem, ProblemCode } from "./problems.ts";
import { TailorCutOffError, TailorInvalidError } from "./tailor.ts";
import type { OutputLang } from "./tailor.ts";
import type { MatchOutput } from "./types.ts";

const LANGUAGE_NAME: Record<OutputLang, string> = { en: "English", zh: "Chinese (中文, Simplified)" };

export interface MatchInput {
  original: string;
  jd: string;
  lang: OutputLang;
}

export function buildMatchRequest(input: MatchInput): { system: string; user: string } {
  const { user, tags } = fenceInputs([
    { name: "original_resume", label: "Original resume", text: input.original },
    { name: "job_description", label: "Job description", text: input.jd },
  ]);
  const system = promptRaw
    .trim()
    .replace("{{LANGUAGE}}", () => LANGUAGE_NAME[input.lang])
    .replace("{{ORIGINAL_TAG}}", () => tags["original_resume"] ?? "")
    .replace("{{JD_TAG}}", () => tags["job_description"] ?? "");
  return { system, user };
}

// ---------------------------------------------------------------- validator
const MAX = { quote: 1000, note: 1000, text: 1500, point: 600 } as const;
const MAX_ERRORS = 12;
const STATUSES = ["evidence", "partial", "missing"];

type Rec = Record<string, unknown>;

/** The problems of a MatchOutput, as { path, code } objects; empty when it is valid. Paths are built from the schema only. */
export function matchProblems(root: unknown, opts: { checked?: boolean } = {}): Problem[] {
  const errors: Problem[] = [];
  const err = (path: string, code: ProblemCode): void => {
    if (errors.length < MAX_ERRORS) errors.push({ path, code });
  };
  const obj = (v: unknown, path: string, keys: readonly string[], optional: readonly string[] = []): Rec | null => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) {
      err(path, "type");
      return null;
    }
    const o = v as Rec;
    for (const k of keys) if (!(k in o)) err(path === "output" ? k : `${path}.${k}`, "missing-key");
    // An unexpected key is reported at the parent path: the key is model text and never becomes part of a path.
    if (Object.keys(o).some((k) => !keys.includes(k) && !optional.includes(k))) err(path, "unexpected-key");
    return o;
  };
  const str = (v: unknown, path: string, max: number): void => {
    if (typeof v !== "string") err(path, "type");
    else if (v.length > max) err(path, "too-long");
  };
  const list = (v: unknown, path: string, min: number, max: number): unknown[] => {
    if (!Array.isArray(v)) {
      err(path, "type");
      return [];
    }
    if (v.length < min || v.length > max) err(path, "count");
    return v.slice(0, max + 1);
  };
  const top = obj(root, "output", ["requirements", "strengths", "gaps", "interviewQuestions", "questionsToAsk"]);
  if (!top) return errors;
  list(top["requirements"], "requirements", 0, 40).forEach((v, i) => {
    const p = `requirements[${i}]`;
    const o = obj(v, p, ["jdQuote", "status", "note"], ["evidenceQuote"]);
    if (!o) return;
    str(o["jdQuote"], `${p}.jdQuote`, MAX.quote);
    if (typeof o["status"] !== "string" || !STATUSES.includes(o["status"])) err(`${p}.status`, "enum");
    if ("evidenceQuote" in o) str(o["evidenceQuote"], `${p}.evidenceQuote`, MAX.quote);
    str(o["note"], `${p}.note`, MAX.note);
  });
  list(top["strengths"], "strengths", opts.checked ? 0 : 3, 5).forEach((v, i) => {
    const p = `strengths[${i}]`;
    const o = obj(v, p, ["jdQuote", "status", "evidenceQuote", "note", "howToTell"]);
    if (!o) return;
    str(o["jdQuote"], `${p}.jdQuote`, MAX.quote);
    if (o["status"] !== "evidence") err(`${p}.status`, "enum");
    str(o["evidenceQuote"], `${p}.evidenceQuote`, MAX.quote);
    str(o["note"], `${p}.note`, MAX.note);
    str(o["howToTell"], `${p}.howToTell`, MAX.text);
  });
  list(top["gaps"], "gaps", 0, 40).forEach((v, i) => {
    const p = `gaps[${i}]`;
    const o = obj(v, p, ["jdQuote", "howToAddress"]);
    if (!o) return;
    str(o["jdQuote"], `${p}.jdQuote`, MAX.quote);
    str(o["howToAddress"], `${p}.howToAddress`, MAX.text);
  });
  list(top["interviewQuestions"], "interviewQuestions", 5, 5).forEach((v, i) => {
    const p = `interviewQuestions[${i}]`;
    const o = obj(v, p, ["question", "starPoints"]);
    if (!o) return;
    str(o["question"], `${p}.question`, MAX.text);
    list(o["starPoints"], `${p}.starPoints`, 1, 8).forEach((x, j) => str(x, `${p}.starPoints[${j}]`, MAX.point));
  });
  list(top["questionsToAsk"], "questionsToAsk", 2, 2).forEach((x, i) => str(x, `questionsToAsk[${i}]`, MAX.text));
  return errors;
}

/** Parses and validates the model's text. Throws an OutputProblemsError whose message lists paths and codes. */
export function parseMatchOutput(text: string): MatchOutput {
  let body = text.trim();
  const fenced = /^```[A-Za-z]*\s*\n([\s\S]*?)\n?```$/.exec(body);
  if (fenced) body = (fenced[1] ?? "").trim();
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new OutputProblemsError([{ path: "output", code: "json" }]);
  }
  const errors = matchProblems(data);
  if (errors.length > 0) throw new OutputProblemsError(errors);
  return data as MatchOutput;
}

// ---------------------------------------------------------------- code check
const flat = (s: string): string => s.normalize("NFC").replace(/\s+/g, " ").trim();

/** Keeps only what the texts contain. A failing item is dropped and counted. Pure. */
export function checkMatch(original: string, jd: string, out: MatchOutput): { kept: MatchOutput; dropped: number } {
  const o = flat(original);
  const j = flat(jd);
  const inJd = (q: string): boolean => flat(q) !== "" && j.includes(flat(q));
  const inOriginal = (q: string): boolean => flat(q) !== "" && o.includes(flat(q));
  let dropped = 0;
  const keep = <T>(items: T[], ok: (x: T) => boolean): T[] =>
    items.filter((x) => {
      if (ok(x)) return true;
      dropped += 1;
      return false;
    });
  const requirements = keep(out.requirements, (r) => {
    if (!inJd(r.jdQuote)) return false;
    if (r.evidenceQuote === undefined) return r.status === "missing";
    return inOriginal(r.evidenceQuote);
  });
  const strengths = keep(out.strengths, (s) => s.status === "evidence" && inJd(s.jdQuote) && inOriginal(s.evidenceQuote));
  const gaps = keep(out.gaps, (g) => inJd(g.jdQuote));
  return {
    kept: structuredClone({ ...out, requirements, strengths, gaps }),
    dropped,
  };
}

// ---------------------------------------------------------------- the call
export interface MatchRun extends MatchInput {
  /** The user's name table (resume-sg#49), masked and restored as for the tailor call. */
  rows?: MaskRow[];
  key: string;
  model: string;
  signal?: AbortSignal;
}

const MAX_TOKENS = 16000;

function restoreMatch(text: string, masked: MaskResult | null): MatchOutput {
  const parsed = parseMatchOutput(text);
  if (!masked) return parsed;
  const { output, problems } = unmaskOutput(parsed, masked);
  if (problems.length > 0) throw new OutputProblemsError(problems);
  return output as MatchOutput;
}

/** One AI call; on a normal end with invalid output one retry with the problems appended; a cut-off answer is not retried. */
export async function runMatch(run: MatchRun): Promise<MatchOutput> {
  const masked = run.rows && run.rows.length > 0 ? maskInputs([run.original, run.jd], run.rows) : null;
  const { system, user } = buildMatchRequest(masked ? { ...run, original: masked.texts[0] ?? "", jd: masked.texts[1] ?? "" } : run);
  const call = (content: string) => {
    // The final check, fail closed: no request leaves with a listed name still in it (retries included).
    if (masked && run.rows) assertMasked([...masked.texts, content.startsWith(user) ? content.slice(user.length) : content], run.rows);
    return callAnthropic({ key: run.key, model: run.model, system, user: content, maxTokens: MAX_TOKENS, ...(run.signal ? { signal: run.signal } : {}) });
  };
  const done = (text: string, tokens: number | null): MatchOutput => {
    const out = restoreMatch(text, masked);
    if (masked && hasTokenLike(out, masked.originals)) throw new TailorInvalidError([], tokens);
    return out;
  };
  const first = await call(user);
  if (first.stopReason === "max_tokens") throw new TailorCutOffError(first.outputTokens);
  let problems: Problem[];
  try {
    return done(first.text, first.outputTokens);
  } catch (e) {
    if (e instanceof TailorInvalidError) throw e;
    problems = e instanceof OutputProblemsError ? e.problems : [];
  }
  const second = await call(`${user}\n\n${retryText(problems)}`);
  if (second.stopReason === "max_tokens") throw new TailorCutOffError(second.outputTokens);
  try {
    return done(second.text, second.outputTokens);
  } catch (e) {
    if (e instanceof TailorInvalidError) throw e;
    throw new TailorInvalidError(problemPathList(e instanceof OutputProblemsError ? e.problems : []), second.outputTokens);
  }
}
