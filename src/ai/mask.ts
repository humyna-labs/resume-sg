// The name mask (resume-sg#49, brief v7.1): names the user lists are swapped for tokens before every AI call and put back after.
// Pure: no DOM, no storage, no network. Every AI call builds its masked texts here and nowhere else.

export type MaskType = "person" | "company" | "school" | "other";
export interface MaskRow {
  type: MaskType;
  written: string;
  showAs?: string;
}

export const MAX_ROWS = 20;
export const MIN_WRITTEN = 2;
export const MAX_WRITTEN = 80;

const PREFIX: Record<MaskType, string> = { person: "PERSON", company: "COMPANY", school: "SCHOOL", other: "OTHER" };

export interface MaskResult {
  /** The masked texts, in the order of the input. */
  texts: string[];
  /** Per row, in row order: "[[COMPANY_1]]". */
  tokens: string[];
  /** token -> row. */
  map: Record<string, MaskRow>;
  /** counts[row][input]: the places replaced. */
  counts: number[][];
  rows: MaskRow[];
}

/** An input already holds something that looks like a token: nothing is sent. */
export class MaskInputError extends Error {
  constructor() {
    super("The resume or the job description already contains text that looks like a name token such as [[COMPANY_1]]. Remove it and try again.");
    this.name = "MaskInputError";
  }
}

const INPUT_TOKEN = /\[\[(?:PERSON|COMPANY|SCHOOL|OTHER)/;
const BRACKETED = /\[{1,2}(?:PERSON|COMPANY|SCHOOL|OTHER|人名|公司|学校|其他)[ _]?\d+\]{0,2}/giu;
const BARE = /(?<![A-Za-z0-9])(?:PERSON|COMPANY|SCHOOL|OTHER)_\d+/g;
const EXACT = /\[\[(?:PERSON|COMPANY|SCHOOL|OTHER)_\d+\]\]/g;

/** Every token-like string of a text: exact tokens and the near misses of section 3. */
export function findTokenLike(text: string): string[] {
  const out: string[] = [];
  const rest = text.replace(BRACKETED, (m) => {
    out.push(m);
    return " ";
  });
  for (const m of rest.matchAll(BARE)) out.push(m[0]);
  return out;
}

const trimmed = (r: MaskRow): string => r.written.trim();

/** null when the row may be added next to the existing ones; otherwise a plain message in both languages. */
export function checkRow(candidate: MaskRow, existing: MaskRow[]): { en: string; zh: string } | null {
  if (existing.length >= MAX_ROWS) return { en: `At most ${MAX_ROWS} rows.`, zh: `最多 ${MAX_ROWS} 行。` };
  const w = trimmed(candidate);
  if (w.length < MIN_WRITTEN) return { en: `Write at least ${MIN_WRITTEN} characters.`, zh: `请至少写 ${MIN_WRITTEN} 个字符。` };
  if (w.length > MAX_WRITTEN) return { en: `At most ${MAX_WRITTEN} characters.`, zh: `最多 ${MAX_WRITTEN} 个字符。` };
  const lower = w.toLowerCase();
  if (existing.some((r) => trimmed(r).toLowerCase() === lower)) return { en: "This name is already in the table.", zh: "这个名字已经在表里了。" };
  return null;
}

/** The token of each row, numbered per type in row order. */
export function tokensFor(rows: MaskRow[]): string[] {
  const n: Record<MaskType, number> = { person: 0, company: 0, school: 0, other: 0 };
  return rows.map((r) => `[[${PREFIX[r.type]}_${(n[r.type] += 1)}]]`);
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matcher(written: string): RegExp {
  const latin = /[\p{Script=Latin}\p{N}]/u.test(written);
  const body = escapeRe(written);
  return new RegExp(latin ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body, "giu");
}

/** Masks the texts with the rows: longest first, one pass, so a token just inserted is never matched again. */
export function maskInputs(texts: string[], rows: MaskRow[]): MaskResult {
  if (texts.some((t) => INPUT_TOKEN.test(t))) throw new MaskInputError();
  const tokens = tokensFor(rows);
  const map: Record<string, MaskRow> = {};
  rows.forEach((r, i) => void (map[tokens[i] as string] = r));
  const order = rows
    .map((_, i) => i)
    .filter((i) => trimmed(rows[i] as MaskRow) !== "")
    .sort((a, b) => trimmed(rows[b] as MaskRow).length - trimmed(rows[a] as MaskRow).length || a - b);
  const counts = rows.map(() => texts.map(() => 0));
  const masked = texts.map((text, ti) => {
    const taken: { start: number; end: number; row: number }[] = [];
    for (const ri of order) {
      for (const m of text.matchAll(matcher(trimmed(rows[ri] as MaskRow)))) {
        const start = m.index;
        const end = start + m[0].length;
        if (taken.some((x) => start < x.end && end > x.start)) continue;
        taken.push({ start, end, row: ri });
      }
    }
    taken.sort((a, b) => a.start - b.start);
    let out = "";
    let at = 0;
    for (const x of taken) {
      out += text.slice(at, x.start) + (tokens[x.row] as string);
      at = x.end;
      (counts[x.row] as number[])[ti] = ((counts[x.row] as number[])[ti] ?? 0) + 1;
    }
    return out + text.slice(at);
  });
  return { texts: masked, tokens, map, counts, rows };
}

const QUOTE_KEYS = new Set(["source", "jdQuote", "evidenceQuote"]);

/**
 * Restores a parsed output. Under the keys source, jdQuote and evidenceQuote a token becomes "as written"; elsewhere it becomes
 * "show as" when set, otherwise "as written". A token-like string that was not sent, written exactly, is a problem.
 * Problem lines are "path: message" and never hold model text. The input is not changed.
 */
export function unmaskOutput(output: unknown, masked: Pick<MaskResult, "map">): { output: unknown; problems: string[] } {
  const problems: string[] = [];
  const visit = (v: unknown, path: string, asWritten: boolean): unknown => {
    if (typeof v === "string") {
      for (const hit of findTokenLike(v)) {
        if (!(hit in masked.map)) {
          if (problems.length < 12) problems.push(`${path}: unknown or malformed name token`);
          break;
        }
      }
      return v.replace(EXACT, (tok) => {
        const row = masked.map[tok];
        if (!row) return tok;
        return asWritten ? row.written : row.showAs !== undefined && row.showAs !== "" ? row.showAs : row.written;
      });
    }
    if (Array.isArray(v)) return v.map((x, i) => visit(x, `${path}[${i}]`, asWritten));
    if (typeof v === "object" && v !== null) {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = visit(x, path === "" ? k : `${path}.${k}`, asWritten || QUOTE_KEYS.has(k));
      return out;
    }
    return v;
  };
  const restored = visit(output, "", false);
  return { output: restored, problems };
}

/** The final guard: true when any string of the value still looks like a token. */
export function hasTokenLike(v: unknown): boolean {
  if (typeof v === "string") return findTokenLike(v).length > 0;
  if (Array.isArray(v)) return v.some(hasTokenLike);
  if (typeof v === "object" && v !== null) return Object.values(v).some(hasTokenLike);
  return false;
}

/** The state of each row of the table: null when it is usable, otherwise why it is left out (the message of checkRow). */
export function rowProblems(rows: MaskRow[]): ({ en: string; zh: string } | null)[] {
  const kept: MaskRow[] = [];
  return rows.map((r) => {
    const p = checkRow(r, kept);
    if (p === null) kept.push(r);
    return p;
  });
}

/** The rows that are sent: those without a problem. */
export function activeRows(rows: MaskRow[]): MaskRow[] {
  const p = rowProblems(rows);
  return rows.filter((_, i) => p[i] === null);
}

/** Splits a masked text into plain and token parts, for display. */
export function splitTokens(text: string): { token: boolean; text: string }[] {
  const out: { token: boolean; text: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(EXACT)) {
    if (m.index > at) out.push({ token: false, text: text.slice(at, m.index) });
    out.push({ token: true, text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ token: false, text: text.slice(at) });
  return out;
}
