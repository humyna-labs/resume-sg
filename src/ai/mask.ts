// The name mask (resume-sg#49, brief v7.1): names the user lists are swapped for tokens before every AI call and put back after.
// Pure: no DOM, no storage, no network. Every AI call builds its masked texts here and nowhere else.
import type { Problem } from "./problems.ts";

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
  /** token -> the distinct texts it replaced in the inputs (they differ only by case). */
  variants?: Record<string, string[]>;
  /** The inputs as given, so a restored quote can be checked against them. */
  originals?: string[];
}

type Restorable = Pick<MaskResult, "map"> & Partial<Pick<MaskResult, "variants" | "originals">>;

/** An input already holds something that looks like a token: nothing is sent. */
export class MaskInputError extends Error {
  constructor() {
    super("The resume or the job description already contains text that looks like a name token such as [[COMPANY_1]]. Remove it and try again.");
    this.name = "MaskInputError";
  }
}

const INPUT_TOKEN = /\[\[\s*(?:PERSON|COMPANY|SCHOOL|OTHER)/i;
const EN_TYPES = ["PERSON", "COMPANY", "SCHOOL", "OTHER"];
/** A word that matches in any case, without the i flag (the all-upper-case form needs the exact case). */
const anyCase = (w: string): string => w.replace(/[A-Z]/g, (c) => `[${c}${c.toLowerCase()}]`);
const EN_ANY = EN_TYPES.map(anyCase).join("|");
const EN_UPPER = EN_TYPES.join("|");
const ZH_TYPES = "人名|公司|学校|其他";
const BRACKETS = "\\[\\](){}【】〔〕〈〉《》「」『』<>";
const OPEN = `[${BRACKETS}]`;
const START = "(?<![A-Za-z0-9])";
/** Token-like: a type name with a number in brackets; an English type name joined by _ or -; ALL CAPS joined by spaces. */
const TOKEN_LIKE = new RegExp(
  [
    `${START}${OPEN}+\\s*(?:${EN_ANY}|${ZH_TYPES})[ _-]*\\d+\\s*${OPEN}*`,
    `${START}(?:${EN_ANY}|${ZH_TYPES})[ _-]*\\d+\\s*${OPEN}+`,
    `${START}(?:${EN_ANY}) *[_-][ _-]*\\d+`,
    `${START}(?:${EN_UPPER}) +\\d+`,
  ].join("|"),
  "gu",
);
const EXACT = /\[\[(?:PERSON|COMPANY|SCHOOL|OTHER)_\d+\]\]/g;

/** Every token-like string of a text (NFKC, any case, spaces, brackets of any width): exact tokens and the near misses. */
export function findTokenLike(text: string): string[] {
  return Array.from(text.normalize("NFKC").matchAll(TOKEN_LIKE), (m) => m[0].trim());
}

const trimmed = (r: MaskRow): string => r.written.trim();

/** null when the row may be added next to the existing ones; otherwise a plain message in both languages. */
export function checkRow(candidate: MaskRow, existing: MaskRow[]): { en: string; zh: string } | null {
  if (existing.length >= MAX_ROWS) return { en: `At most ${MAX_ROWS} rows.`, zh: `最多 ${MAX_ROWS} 行。` };
  const w = trimmed(candidate);
  if (w.length === 0) return { en: `Write at least ${MIN_WRITTEN} characters.`, zh: `请至少写 ${MIN_WRITTEN} 个字符。` };
  if (w.length < MIN_WRITTEN) return { en: "A single character is easily replaced by mistake; write the full name.", zh: "单字容易误替换，请填写完整名称。" };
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

/** Full-width Latin letters and digits become half width, one character for one character; nothing else changes. */
const fold = (s: string): string => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const WORD_CHAR = "[\\p{Script=Latin}\\p{Nd}]";

/** The matcher of a name, to be run on folded NFC text: Latin/digit boundaries only, any whitespace run between words. */
function matcher(written: string): RegExp {
  const folded = fold(written.normalize("NFC").trim());
  const latin = new RegExp(WORD_CHAR, "u").test(folded);
  const body = folded.split(/\s+/).map(escapeRe).join("\\s+");
  return new RegExp(latin ? `(?<!${WORD_CHAR})${body}(?!${WORD_CHAR})` : body, "giu");
}

/**
 * The final check, fail closed: the index of the first row whose written text is still found in one of the (masked) texts,
 * with the matching rules above; inserted tokens are skipped. null when nothing is left.
 */
export function findLeftover(texts: string[], rows: MaskRow[]): number | null {
  const prepared = texts.map((t) => fold(t.normalize("NFC")).replace(EXACT, "\u0001"));
  for (let i = 0; i < rows.length; i++) {
    const w = trimmed(rows[i] as MaskRow);
    if (w === "") continue;
    if (prepared.some((t) => matcher(w).test(t))) return i;
  }
  return null;
}

/** The rows of the match analysis: base rows first, then the current ones; a name already there is not added again. */
export function unionRows(base: MaskRow[], current: MaskRow[]): MaskRow[] {
  const key = (r: MaskRow): string => trimmed(r).normalize("NFC").toLowerCase();
  const out: MaskRow[] = [];
  for (const r of [...base, ...current]) if (trimmed(r) !== "" && !out.some((x) => key(x) === key(r))) out.push(r);
  return out;
}

/** The final check found a name that the masking left in a text: nothing is sent. */
export class MaskLeftoverError extends Error {
  readonly row: MaskRow;
  readonly index: number;
  constructor(index: number, row: MaskRow) {
    super("A listed name was not fully replaced; nothing was sent.");
    this.name = "MaskLeftoverError";
    this.index = index;
    this.row = row;
  }
}

/** Throws MaskLeftoverError when a row's name is still in the texts about to be sent. */
export function assertMasked(texts: string[], rows: MaskRow[]): void {
  const i = findLeftover(texts, rows);
  if (i !== null) throw new MaskLeftoverError(i, rows[i] as MaskRow);
}

/** Masks the texts with the rows: longest first, one pass, so a token just inserted is never matched again. */
export function maskInputs(rawTexts: string[], rows: MaskRow[]): MaskResult {
  const texts = rawTexts.map((t) => t.normalize("NFC"));
  if (texts.some((t) => INPUT_TOKEN.test(t))) throw new MaskInputError();
  const tokens = tokensFor(rows);
  const map: Record<string, MaskRow> = {};
  rows.forEach((r, i) => void (map[tokens[i] as string] = r));
  const order = rows
    .map((_, i) => i)
    .filter((i) => trimmed(rows[i] as MaskRow) !== "")
    .sort((a, b) => trimmed(rows[b] as MaskRow).length - trimmed(rows[a] as MaskRow).length || a - b);
  const counts = rows.map(() => texts.map(() => 0));
  const variants: Record<string, string[]> = {};
  const masked = texts.map((text, ti) => {
    const folded = fold(text);
    const taken: { start: number; end: number; row: number }[] = [];
    for (const ri of order) {
      for (const m of folded.matchAll(matcher(trimmed(rows[ri] as MaskRow)))) {
        const start = m.index;
        const end = start + m[0].length;
        if (taken.some((x) => start < x.end && end > x.start)) continue;
        taken.push({ start, end, row: ri });
        const seen = (variants[tokens[ri] as string] ??= []);
        const shown = text.slice(start, end);
        if (!seen.includes(shown)) seen.push(shown);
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
  return { texts: masked, tokens, map, counts, rows, variants, originals: [...texts] };
}

/** A quote gets the text the original holds: the variant of each token that makes the whole quote a substring of an input. */
function restoreQuote(v: string, masked: Restorable): string {
  const parts = v.split(/(\[\[(?:PERSON|COMPANY|SCHOOL|OTHER)_\d+\]\])/);
  const options = parts.map((p, i): string[] => {
    if (i % 2 === 0) return [p];
    const row = masked.map[p];
    if (!row) return [p];
    const vs = masked.variants?.[p];
    return vs && vs.length > 0 ? vs : [trimmed(row)];
  });
  const originals = masked.originals;
  let budget = 256;
  const search = (i: number, acc: string): string | null => {
    if (i === options.length) return !originals || originals.some((o) => o.includes(acc)) ? acc : null;
    for (const o of options[i] as string[]) {
      if (budget-- <= 0) return null;
      const r = search(i + 1, acc + o);
      if (r !== null) return r;
    }
    return null;
  };
  return search(0, "") ?? options.map((o) => o[0]).join("");
}

const QUOTE_KEYS = new Set(["source", "jdQuote", "evidenceQuote"]);

/**
 * Restores a parsed output. Under the keys source, jdQuote and evidenceQuote a token becomes "as written"; elsewhere it becomes
 * "show as" when set, otherwise "as written". A token-like string that was not sent, written exactly, is a problem.
 * Problems are { path, code } objects and never hold model text. The input is not changed.
 */
export function unmaskOutput(output: unknown, masked: Restorable): { output: unknown; problems: Problem[] } {
  const problems: Problem[] = [];
  const visit = (v: unknown, path: string, asWritten: boolean): unknown => {
    if (typeof v === "string") {
      const rest = v.replace(EXACT, (tok) => (tok in masked.map ? " " : tok));
      const sentText = (masked.originals ?? []).map((o) => o.normalize("NFKC").toLowerCase());
      for (const hit of findTokenLike(rest)) {
        if (!sentText.some((o) => o.includes(hit.toLowerCase()))) {
          if (problems.length < 12) problems.push({ path, code: "token" });
          break;
        }
      }
      if (asWritten) return restoreQuote(v, masked);
      return v.replace(EXACT, (tok) => {
        const row = masked.map[tok];
        if (!row) return tok;
        return row.showAs !== undefined && row.showAs !== "" ? row.showAs : (masked.variants?.[tok]?.[0] ?? trimmed(row));
      });
    }
    if (Array.isArray(v)) return v.map((x, i) => visit(x, `${path}[${i}]`, asWritten));
    if (typeof v === "object" && v !== null) {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        // A key from the model joins a path only when it is a plain identifier; otherwise the parent's path stands.
        const child = !/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(k) ? path : path === "" ? k : `${path}.${k}`;
        out[k] = visit(x, child, asWritten || QUOTE_KEYS.has(k));
      }
      return out;
    }
    return v;
  };
  const restored = visit(output, "", false);
  return { output: restored, problems };
}

/** The final guard: true when any string of the value still looks like a token. */
export function hasTokenLike(v: unknown, originals?: string[]): boolean {
  if (typeof v === "string") {
    const sent = (originals ?? []).map((o) => o.normalize("NFKC").toLowerCase());
    return findTokenLike(v).some((hit) => !sent.some((o) => o.includes(hit.toLowerCase())));
  }
  if (Array.isArray(v)) return v.some((x) => hasTokenLike(x, originals));
  if (typeof v === "object" && v !== null) return Object.values(v).some((x) => hasTokenLike(x, originals));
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
