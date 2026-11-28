import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useT } from "../../i18n/index.ts";
import { TEMPLATES, referenceSample } from "../../templates/index.ts";
import type { TemplateId } from "../../templates/index.ts";
import { TemplateView } from "../templates/TemplateView.tsx";
import { PAGE_W } from "../../layout/pageFit.ts";
import { TPL_KEY } from "./ResultView.tsx";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]";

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
  const uid = useId();
  const [shown, setShown] = useState<TemplateId>(initial);
  const [pages, setPages] = useState(1);
  const [scale, setScale] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const sample = useMemo(() => referenceSample(lang), [lang]);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
    return () => opener?.focus();
  }, [opener]);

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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const root = box.current;
      if (!root) return;
      const list = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (x) => x.getAttribute("tabindex") !== "-1" && !(x as HTMLButtonElement).disabled,
      );
      const first = list[0];
      const last = list[list.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!root.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const header = t("wz.prev.sample").replace("{n}", "1").replace("{m}", String(pages));
  return (
    <div className="fmodal pvmodal">
      <div className="pvdialog" role="dialog" aria-modal="true" aria-labelledby={`${uid}-h`} ref={box}>
        <div className="pvhead">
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
          <span className="pvcount" id={`${uid}-h`}>
            {header}
          </span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={onClose}>
            {t("wz.prev.close")}
          </button>
        </div>
        <div className="pvbody" ref={body}>
          <div className="pvpages" style={{ zoom: scale }}>
            <TemplateView key={shown} id={shown} resume={sample} lang={lang} />
          </div>
        </div>
        <div className="pvfoot">
          <span className="fsmall pvnote">{t("wz.prev.note")}</span>
          <button type="button" className="btn btn-primary" onClick={() => onUse(shown)}>
            {t("wz.prev.use")}
          </button>
        </div>
      </div>
    </div>
  );
}
