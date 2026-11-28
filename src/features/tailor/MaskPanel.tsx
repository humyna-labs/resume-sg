// Step 4: the name mask (brief v7.1 section 1). Text nodes only.
import { useEffect, useMemo, useRef } from "react";
import { MAX_ROWS, maskInputs, validateRows } from "../../ai/mask.ts";
import type { MaskResult, MaskRow, MaskType } from "../../ai/mask.ts";
import type { StrKey } from "../../i18n/en.ts";
import { useLang, useT } from "../../i18n/index.ts";

const TYPES: MaskType[] = ["person", "company", "school", "other"];
const TOKEN_SPLIT = /(\[\[(?:PERSON|COMPANY|SCHOOL|OTHER)_\d+\]\])/;

/** Places replaced in total and the names that were found at least once. */
export function maskTotals(m: MaskResult): { names: number; places: number } {
  let names = 0;
  let places = 0;
  m.counts.forEach((c, i) => {
    const n = c.reduce((a, b) => a + b, 0);
    if (m.tokens[i] !== "" && n > 0) names += 1;
    places += n;
  });
  return { names, places };
}

interface PanelProps {
  rows: MaskRow[];
  onRows: (rows: MaskRow[]) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  original: string;
  jd: string;
  onSee: () => void;
}

export function MaskPanel({ rows, onRows, open, onOpen, original, jd, onSee }: PanelProps) {
  const t = useT();
  const { lang } = useLang();
  const masked = useMemo(() => maskInputs([original, jd], rows), [original, jd, rows]);
  const problems = useMemo(() => new Map(validateRows(rows).map((p) => [p.index, p.message[lang]])), [rows, lang]);
  const patch = (i: number, p: Partial<MaskRow>) => onRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const field = (i: number, k: "written" | "showAs", v: string) =>
    onRows(
      rows.map((r, j) => {
        if (j !== i) return r;
        const n = { ...r, [k]: v };
        if (k === "showAs" && v === "") delete n.showAs;
        return n;
      }),
    );
  return (
    <section className="mask" data-testid="mask-panel">
      {!open ? (
        <div className="mask-collapsed">
          <span>
            <b>{t("mask.title")}</b>
            <span className="mask-opt"> · {t("mask.opt")} · {t("mask.collapsed")}</span>
          </span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => onOpen(true)}>
            {t("mask.setup")}
          </button>
        </div>
      ) : (
        <>
          <div className="mask-hdr">
            <b>
              {t("mask.title")}
              <span className="mask-opt"> {t("mask.opt")}</span>
            </b>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => onOpen(false)}>
              {t("mask.hide")}
            </button>
          </div>
          <p className="mask-why">{t("mask.intro")}</p>
          <div className="mask-table" data-testid="mask-table">
            <div className="mask-grid mask-th" aria-hidden="true">
              <span>{t("mask.col.type")}</span>
              <span>{t("mask.col.written")}</span>
              <span>{t("mask.col.showAs")}</span>
              <span>{t("mask.col.token")}</span>
              <span />
            </div>
            {rows.map((r, i) => {
              const token = masked.tokens[i] ?? "";
              const c = masked.counts[i] ?? [0, 0];
              const inResume = c[0] ?? 0;
              const inJd = c[1] ?? 0;
              const found = inResume + inJd > 0;
              const parts = [
                inResume > 0 ? t("mask.cnt.resume").replace("{n}", String(inResume)) : "",
                inJd > 0 ? t("mask.cnt.jd").replace("{n}", String(inJd)) : "",
              ].filter((x) => x !== "");
              const err = problems.get(i);
              return (
                <div className="mask-row" data-testid="mask-row" key={i}>
                  <div className="mask-grid">
                    <select aria-label={t("mask.col.type")} className="input" value={r.type} onChange={(e) => patch(i, { type: e.target.value as MaskType })}>
                      {TYPES.map((x) => (
                        <option key={x} value={x}>
                          {t(`mask.type.${x}` as StrKey)}
                        </option>
                      ))}
                    </select>
                    <input aria-label={t("mask.col.written")} className="input" type="text" value={r.written} onChange={(e) => field(i, "written", e.target.value)} />
                    <input
                      aria-label={t("mask.col.showAs")}
                      className="input"
                      type="text"
                      placeholder={t("mask.showPlaceholder")}
                      value={r.showAs ?? ""}
                      onChange={(e) => field(i, "showAs", e.target.value)}
                    />
                    <div>
                      <span className="mask-tok" data-testid="mask-token">{token}</span>
                      <span className={`mask-cnt${token !== "" && !found ? " warn" : ""}`} data-testid="mask-count" data-warn={token !== "" && !found ? "true" : undefined}>
                        {token === "" ? "" : found ? parts.join(" · ") : t("mask.notFound")}
                      </span>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost" aria-label={t("mask.remove")} onClick={() => onRows(rows.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </div>
                  {err ? (
                    <p className="field-error" role="alert" data-testid="mask-row-error">
                      {err}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mask-add">
            <button type="button" className="btn btn-sm btn-secondary" disabled={rows.length >= MAX_ROWS} onClick={() => onRows([...rows, { type: "company", written: "" }])}>
              {t("mask.add")}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onSee}>
              {t("mask.see")}
            </button>
            <span className="fsmall mask-counter">{t("mask.counter").replace("{n}", String(rows.length))}</span>
          </div>
          <p className="mask-note">
            <b>{t("mask.noteLabel")}</b> {t("mask.note1")}
            <br />
            {t("mask.note2")}
          </p>
        </>
      )}
    </section>
  );
}

/** The masked resume and JD exactly as they are sent; every token in its own element. */
export function MaskSentModal({ original, jd, rows, onClose }: { original: string; jd: string; rows: MaskRow[]; onClose: () => void }) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const masked = useMemo(() => maskInputs([original, jd], rows), [original, jd, rows]);
  const { names, places } = maskTotals(masked);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const render = (text: string) =>
    text.split(TOKEN_SPLIT).map((part, i) =>
      i % 2 === 1 ? (
        <span key={i} className="mask-tok" data-token="true">
          {part}
        </span>
      ) : (
        part
      ),
    );
  return (
    <div className="fmodal">
      <div
        className="fdialog mask-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mask-modal-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Tab") {
            e.preventDefault();
            closeRef.current?.focus();
          }
        }}
      >
        <div className="mask-hdr">
          <b id="mask-modal-title">{t("mask.modal.title")}</b>
          <span className="fsmall">{t("mask.modal.stats").replace("{n}", String(names)).replace("{m}", String(places))}</span>
          <button type="button" ref={closeRef} className="btn btn-sm btn-ghost" onClick={onClose}>
            {t("mask.modal.close")}
          </button>
        </div>
        <div className="mask-sent" data-testid="mask-sent">
          <span className="mask-lbl">{t("mask.modal.resume")}</span>
          {"\n"}
          {render(masked.texts[0] ?? "")}
          {"\n\n"}
          <span className="mask-lbl">{t("mask.modal.jd")}</span>
          {"\n"}
          {render(masked.texts[1] ?? "")}
        </div>
        <div className="mask-foot">
          <span className="fsmall">{t("mask.modal.help")}</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
            {t("mask.modal.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}
