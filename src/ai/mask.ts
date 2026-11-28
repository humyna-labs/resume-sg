// Name mask (brief v7.1): names the user lists are swapped for tokens before every AI call and put back after.
// Pure: no DOM, no network, no storage. Both AI calls (tailor, match) mask and restore only through this module.

export type MaskType = "person" | "company" | "school" | "other";
export interface MaskRow {
  type: MaskType;
  written: string;
  showAs?: string;
}

export const MAX_ROWS = 20;
export const MIN_WRITTEN = 2;
export const MAX_WRITTEN = 80;

const TYPE_WORD: Record<MaskType, string> = { person: "PERSON", company: "COMPANY", school: "SCHOOL", other: "OTHER" };
/** Fields of a parsed output that are copied from the original: they get the "as written" text. */
const SOURCE_KEYS = new Set(["source", "jdQuote", "evidenceQuote"]);

// ---------------------------------------------------------------- token-like strings
const TOKEN_WORDS = "PERSON|COMPANY|SCHOOL|OTHER";
const OPEN_RE = new RegExp(`\\[\\[\\s*(?:${TOKEN_WORDS})`, "i");
const WELL_FORMED = new RegExp(`\\[\\[(?:${TOKEN_WORDS})_\\d+\\]\\]`, "g");
const NEAR_RES: RegExp[] = [
  OPEN_RE,
  new RegExp(`\\[{1,2}\\s*(?:${TOKEN_WORDS}|公司|人名|学校|其他)\\s*[_\\-\\s]?\\s*\\d+\\s*\\]{0,2}`, "i"),
  new RegExp(`\\b(?:${TOKEN_WORDS})_\\d+`, "i"),
];

/** "[[" followed by PERSON, COMPANY, SCHOOL or OTHER anywhere in the text. */
export function hasTokenLike(text: string): boolean {
  return OPEN_RE.test(text);
}
const nearMiss = (text: string): boolean => NEAR_RES.some((re) => re.test(text));

/** The resume or the job description already holds something that looks like a token: nothing is sent. */
export class MaskInputError extends Error {
  constructor() {
    super("Your resume or job description already contains text that looks like a name token, such as [[COMPANY_1]]. Remove it and try again.");
    this.name = "MaskInputError";
  }
}

// ---------------------------------------------------------------- rows
export interface RowProblem {
  index: number;
  code: "too-many" | "too-short" | "too-long" | "duplicate";
  message: { zh: string; en: string };
}

const MESSAGES: Record<RowProblem["code"], { zh: string; en: string }> = {
  "too-many": { zh: "最多 20 行，不能再添加。", en: "At most 20 rows; no more can be added." },
  "too-short": { zh: "“原文里的写法”至少 2 个字符。", en: "“As written in the original” needs at least 2 characters." },
  "too-long": { zh: "“原文里的写法”最多 80 个字符。", en: "“As written in the original” can have at most 80 characters." },
  duplicate: { zh: "这个名字已经在表里了（不区分大小写）。", en: "This name is already in the table (case does not matter)." },
};

const len = (s: string): number => [...s].length;

/** Refusals of the table: more than 20 rows, "as written" under 2 or over 80 characters, duplicates. A blank row is not a problem, it is just not applied. */
export function validateRows(rows: MaskRow[]): RowProblem[] {
  const out: RowProblem[] = [];
  const seen = new Set<string>();
  rows.forEach((r, index) => {
    const w = r.written.trim();
    const add = (code: RowProblem["code"]): void => void out.push({ index, code, message: MESSAGES[code] });
    if (index >= MAX_ROWS) return add("too-many");
    if (w === "") return;
    if (len(w) < MIN_WRITTEN) return add("too-short");
    if (len(w) > MAX_WRITTEN) return add("too-long");
    const k = w.toLowerCase();
    if (seen.has(k)) return add("duplicate");
    seen.add(k);
  });
  return out;
}

// ---------------------------------------------------------------- masking
interface Entry {
  token: string;
  written: string;
  showAs: string;
}
export interface MaskResult {
  /** The masked texts, in the order of the input. */
  texts: string[];
  /** tokens[i] belongs to rows[i]; "" for a row that is not applied (blank, refused). */
  tokens: string[];
  /** counts[i][j]: places of texts[j] replaced for rows[i]. */
  counts: number[][];
  /** The token map, used by unmaskOutput. */
  map: Entry[];
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;
const LETTER_OR_DIGIT = "[\\p{L}\\p{N}]";

/** Start and end of every non-overlapping match of one name in a text. */
export function find(text: string, written: string): [number, number][] {
  const hits: [number, number][] = [];
  if (LATIN_OR_DIGIT.test(written)) {
    const re = new RegExp(`(?<!${LETTER_OR_DIGIT})${escapeRe(written)}(?!${LETTER_OR_DIGIT})`, "giu");
    for (const m of text.matchAll(re)) hits.push([m.index, m.index + m[0].length]);
  } else {
    let from = 0;
    for (;;) {
      const i = text.indexOf(written, from);
      if (i < 0) break;
      hits.push([i, i + written.length]);
      from = i + written.length;
    }
  }
  return hits;
}

/** Replaces the listed names by tokens in every text: rows longest first, one pass, so a token is never matched again. */
export function maskInputs(texts: string[], rows: MaskRow[]): MaskResult {
  const refused = new Set(validateRows(rows).map((p) => p.index));
  const numbers: Record<MaskType, number> = { person: 0, company: 0, school: 0, other: 0 };
  const tokens: string[] = [];
  const active: { index: number; written: string }[] = [];
  const map: Entry[] = [];
  rows.forEach((r, i) => {
    const written = r.written.trim();
    if (written === "" || refused.has(i)) {
      tokens.push("");
      return;
    }
    numbers[r.type] += 1;
    const token = `[[${TYPE_WORD[r.type]}_${numbers[r.type]}]]`;
    tokens.push(token);
    active.push({ index: i, written });
    map.push({ token, written, showAs: (r.showAs ?? "").trim() });
  });
  const counts = rows.map(() => texts.map(() => 0));
  const byLength = [...active].sort((a, b) => len(b.written) - len(a.written) || a.index - b.index);
  const masked = texts.map((text, j) => {
    const claimed: { start: number; end: number; row: number }[] = [];
    for (const row of byLength) {
      for (const [start, end] of find(text, row.written)) {
        if (claimed.some((c) => start < c.end && end > c.start)) continue;
        claimed.push({ start, end, row: row.index });
      }
    }
    claimed.sort((a, b) => a.start - b.start);
    let out = "";
    let at = 0;
    for (const c of claimed) {
      out += text.slice(at, c.start) + (tokens[c.row] ?? "");
      at = c.end;
      const line = counts[c.row];
      if (line) line[j] = (line[j] ?? 0) + 1;
    }
    return out + text.slice(at);
  });
  return { texts: masked, tokens, counts, map };
}

// ---------------------------------------------------------------- restore
type Json = unknown;

/** Restores a parsed output by section 3 and lists the token problems as "path: message" lines. The input is not changed. */
export function unmaskOutput<T>(output: T, masked: MaskResult): { output: T; problems: string[] } {
  const byToken = new Map(masked.map.map((e) => [e.token, e]));
  const problems: string[] = [];
  const problem = (path: string, msg: string): void => void problems.push(`${path || "output"}: ${msg}`);
  const restore = (s: string, asWritten: boolean): string =>
    s.replace(WELL_FORMED, (t) => {
      const e = byToken.get(t);
      if (!e) return t;
      return asWritten ? e.written : e.showAs !== "" ? e.showAs : e.written;
    });
  const walk = (v: Json, path: string, key: string): Json => {
    if (typeof v === "string") {
      const rest = v.replace(WELL_FORMED, (t) => (byToken.has(t) ? "" : t));
      if (nearMiss(rest)) {
        problem(path, "contains a name token that was not sent; copy the tokens exactly as given");
        return v;
      }
      const back = restore(v, SOURCE_KEYS.has(key));
      if (nearMiss(back)) problem(path, "still contains a name token after the names were put back");
      return back;
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`, key));
    if (typeof v === "object" && v !== null) {
      const o: Record<string, Json> = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x, path === "" ? k : `${path}.${k}`, k);
      return o;
    }
    return v;
  };
  return { output: walk(output, "", "") as T, problems };
}
