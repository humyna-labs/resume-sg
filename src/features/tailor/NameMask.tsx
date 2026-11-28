// Step 4: the name mask (resume-sg#49). The table of names that are swapped for tokens before every AI call.
// Everything is rendered as text nodes.
import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { MAX_ROWS, rowProblems, splitTokens } from "../../ai/mask.ts";
import type { MaskResult, MaskRow, MaskType } from "../../ai/mask.ts";
import type { StrKey } from "../../i18n/en.ts";
import { useLang, useT } from "../../i18n/index.ts";

const TYPES: MaskType[] = ["person", "company", "school", "other"];
const TYPE_KEY: Record<MaskType, StrKey> = {
  person: "mask.type.person",
  company: "mask.type.company",
  school: "mask.type.school",
  other: "mask.type.other",
};

type TFn = ReturnType<typeof useT>;
const fill = (s: string, vars: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

/** How many names were found and in how many places, over the usable rows. */
export function maskTotals(masked: MaskResult | null): { names: number; places: number } {
  if (!masked) return { names: 0, places: 0 };
  let names = 0;
  let places = 0;
  for (const c of masked.counts) {
    const n = c.reduce((a, b) => a + b, 0);
    if (n > 0) names += 1;
    places += n;
  }
  return { names, places };
}

export function NameMaskSummary({ masked, onEdit }: { masked: MaskResult | null; onEdit: () => void }) {
  const t = useT();
  const { names, places } = maskTotals(masked);
  return (
    <div className="wz-row" data-row="mask" data-testid="mask-summary">
      <span>{t("mask.sum.label")}</span>{" "}
      <b className="wz-val">{fill(t("mask.sum.text"), { n: names, m: places })}</b>{" "}
      <button type="button" className="btn btn-sm btn-ghost" onClick={onEdit}>
        {t("wz.edit")}
      </button>
    </div>
  );
}

function countLine(t: TFn, c: number[] | undefined): string {
  const parts: string[] = [];
  if ((c?.[0] ?? 0) > 0) parts.push(fill(t("mask.cnt.resume"), { n: c?.[0] ?? 0 }));
  if ((c?.[1] ?? 0) > 0) parts.push(fill(t("mask.cnt.jd"), { n: c?.[1] ?? 0 }));
  return parts.join(" · ");
}

export function NameMaskPanel(p: {
  rows: MaskRow[];
  onChange: (rows: MaskRow[]) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The mask of the current texts with the usable rows; null when the texts cannot be masked. */
  masked: MaskResult | null;
  onSee: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const problems = rowProblems(p.rows);
  // usable row -> its position in masked.rows
  const slot = problems.map((x, i) => (x === null ? problems.slice(0, i).filter((y) => y === null).length : -1));
  const update = (i: number, patch: Partial<MaskRow>) => {
    const next = p.rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
    const row = next[i];
    if (row && row.showAs === "") delete row.showAs;
    p.onChange(next);
  };
  const add = () => {
    if (p.rows.length >= MAX_ROWS) return;
    p.onChange([...p.rows, { type: "company", written: "" }]);
  };

  if (!p.open) {
    return (
      <div className="mask collapsed" data-testid="mask-panel">
        <span>
          <b>{t("mask.title")}</b> <span className="mask-opt">{t("mask.sub")}</span>
        </span>
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => p.onOpen(true)}>
          {t("mask.open")}
        </button>
      </div>
    );
  }
  return (
    <div className="mask" data-testid="mask-panel">
      <div className="mask-hdr">
        <b>
          {t("mask.title")} <span className="mask-opt">{t("mask.optional")}</span>
        </b>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => p.onOpen(false)}>
          {t("mask.hide")}
        </button>
      </div>
      <p className="mask-why">{t("mask.intro")}</p>
      {p.rows.length > 0 ? (
        <div className="mask-rows">
          <div className="mask-row mask-head" aria-hidden="true">
            <span className="mask-th">{t("mask.col.type")}</span>
            <span className="mask-th">{t("mask.col.written")}</span>
            <span className="mask-th">{t("mask.col.showAs")}</span>
            <span className="mask-th">{t("mask.col.token")}</span>
            <span />
          </div>
          {p.rows.map((r, i) => {
            const problem = problems[i] ?? null;
            const s = slot[i] ?? -1;
            const token = s >= 0 ? (p.masked?.tokens[s] ?? null) : null;
            const line = s >= 0 && p.masked ? countLine(t, p.masked.counts[s]) : "";
            const note = problem !== null ? (r.written.trim() === "" ? "" : problem[lang]) : p.masked && line === "" ? t("mask.notFound") : line;
            return (
              <div className="mask-row" data-testid="mask-row" key={i}>
                <select aria-label={t("mask.col.type")} className="input" value={r.type} onChange={(e) => update(i, { type: e.target.value as MaskType })}>
                  {TYPES.map((x) => (
                    <option key={x} value={x}>
                      {t(TYPE_KEY[x])}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="input"
                  aria-label={t("mask.col.written")}
                  value={r.written}
                  onChange={(e) => update(i, { written: e.target.value })}
                />
                <input
                  type="text"
                  className="input"
                  aria-label={t("mask.col.showAs")}
                  placeholder={t("mask.showAs.ph")}
                  value={r.showAs ?? ""}
                  onChange={(e) => update(i, { showAs: e.target.value })}
                />
                <div>
                  <span className="mask-tok" data-testid="mask-token">
                    {token ?? ""}
                  </span>
                  <span className={`mask-cnt${note === t("mask.notFound") || problem !== null ? " warn" : ""}`} data-testid="mask-count">
                    {note}
                  </span>
                </div>
                <button
                  type="button"
                  className="mask-x"
                  data-testid="mask-remove"
                  aria-label={t("mask.remove")}
                  onClick={() => p.onChange(p.rows.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="mask-add">
        <button type="button" className="btn btn-sm btn-secondary" disabled={p.rows.length >= MAX_ROWS} onClick={add}>
          {t("mask.add")}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={p.onSee}>
          {t("mask.see")} ›
        </button>
        <span className="fsmall mask-n">{fill(t("mask.rows"), { n: p.rows.length })}</span>
      </div>
      <p className="mask-note">{t("mask.note")}</p>
    </div>
  );
}

function Highlighted({ text }: { text: string }) {
  return (
    <>
      {splitTokens(text).map((part, i) =>
        part.token ? (
          <span key={i} className="mask-tok" data-testid="mask-preview-token">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** The masked resume and JD exactly as they are sent. */
export function MaskPreview({ masked, onClose }: { masked: MaskResult; onClose: () => void }) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const { names, places } = maskTotals(masked);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
  };
  return (
    <div className="fmodal">
      <div className="mask-modal" role="dialog" aria-modal="true" aria-labelledby="mask-preview-title" onKeyDown={onKey}>
        <div className="mask-mh">
          <button type="button" ref={closeRef} className="btn btn-sm btn-ghost" onClick={onClose}>
            {t("mask.preview.close")}
          </button>
          <b id="mask-preview-title">{t("mask.preview.title")}</b>
          <span className="fsmall">{fill(t("mask.preview.count"), { n: names, m: places })}</span>
        </div>
        <div className="mask-sent" data-testid="mask-preview">
          <div className="mask-lbl">{t("mask.preview.resume")}</div>
          <div className="mask-text">
            <Highlighted text={masked.texts[0] ?? ""} />
          </div>
          <div className="mask-lbl">{t("mask.preview.jd")}</div>
          <div className="mask-text">
            <Highlighted text={masked.texts[1] ?? ""} />
          </div>
        </div>
        <div className="mask-mf">
          <span className="fsmall">{t("mask.preview.help")}</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
            {t("mask.preview.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}
