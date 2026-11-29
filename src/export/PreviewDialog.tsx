import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "../app/Dialog.tsx";
import { useT } from "../i18n/index.ts";
import { TEMPLATES, referenceSample } from "../templates/index.ts";
import type { TemplateId } from "../templates/index.ts";
import { TemplateView } from "../features/templates/TemplateView.tsx";
import { PAGE_W } from "../layout/pageFit.ts";
import { TPL_KEY } from "../features/tailor/ResultView.tsx";

interface Props {
  /** The template whose card opened the dialog. */
  initial: TemplateId;
  lang: "en" | "zh";
  opener: HTMLElement | null;
  /** "Use this template": select it. The dialog is closed by the parent. */
  onUse: (id: TemplateId) => void;
  onClose: () => void;
}

/** A4 sample of a template, read-only. The switch inside changes the pages shown, not the selection. */
export function PreviewDialog({ initial, lang, opener, onUse, onClose }: Props) {
  const t = useT();
  const [shown, setShown] = useState<TemplateId>(initial);
  const [pages, setPages] = useState(1);
  const [scale, setScale] = useState(1);
  const body = useRef<HTMLDivElement>(null);
  const sample = useMemo(() => referenceSample(lang), [lang]);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const count = () => setPages(Math.max(1, el.querySelectorAll("[data-page]").length));
    count();
    const mo = new MutationObserver(count);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [shown]);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const avail = el.clientWidth - parseFloat(cs.paddingLeft || "0") - parseFloat(cs.paddingRight || "0");
      if (avail > 0) setScale(Math.min(1, avail / PAGE_W));
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const header = t("wz.prev.sample").replace("{n}", "1").replace("{m}", String(pages));
  return (
    <Dialog
      role="dialog"
      variant="sheet"
      className="pvdialog"
      focusSelector='[role="radio"][aria-checked="true"]'
      returnFocus={() => opener}
      onCancel={onClose}
      header={(headingId) => (
        <>
          <div className="fseg" role="radiogroup" aria-label={t("wz.lbl.template")}>
            {TEMPLATES.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={shown === x.id}
                className={shown === x.id ? "on" : ""}
                onClick={() => setShown(x.id)}
              >
                {t(TPL_KEY[x.id])}
              </button>
            ))}
          </div>
          <span className="pvcount" id={headingId}>
            {header}
          </span>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t("wz.prev.close")}
          </button>
        </>
      )}
      footer={
        <>
          <span className="fsmall pvnote">{t("wz.prev.note")}</span>
          <button type="button" className="btn btn-primary" onClick={() => onUse(shown)}>
            {t("wz.prev.use")}
          </button>
        </>
      }
    >
      <div className="pvbody" ref={body}>
        <div className="pvpages" style={{ zoom: scale }}>
          <TemplateView key={shown} id={shown} resume={sample} lang={lang} />
        </div>
      </div>
    </Dialog>
  );
}
