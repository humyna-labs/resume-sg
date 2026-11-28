import { useEffect, useId, useRef, useState } from "react";
import { useT } from "../i18n/index.ts";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]";

export type BrowserKind = "chromeEdge" | "safari" | "firefox" | "ios" | "android" | "other";

/** Picks the hint line from the user agent. The user agent is only read here; it is never stored or sent. */
export function browserKind(ua: string): BrowserKind {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Firefox|FxiOS/i.test(ua)) return "firefox";
  if (/Edg(e|A|iOS)?\//.test(ua) || /Chrome|Chromium/i.test(ua)) return "chromeEdge";
  if (/Safari/i.test(ua) && /Macintosh|Mac OS X/i.test(ua)) return "safari";
  return "other";
}

const HINT = {
  chromeEdge: "pdfguide.hint.chromeEdge",
  safari: "pdfguide.hint.safari",
  firefox: "pdfguide.hint.firefox",
  ios: "pdfguide.hint.ios",
  android: "pdfguide.hint.android",
  other: "pdfguide.hint.other",
} as const;

interface Props {
  /** Called with the state of the "don't show again" box. */
  onPrint: (dontAsk: boolean) => void;
  onClose: () => void;
}

/** In-page explanation shown before the browser's print window. Focus handling follows PreviewDialog. */
export function PdfGuideDialog({ onPrint, onClose }: Props) {
  const t = useT();
  const uid = useId();
  const [again, setAgain] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    box.current?.querySelector<HTMLElement>("button.btn-primary")?.focus();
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

  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return (
    <div className="fmodal pvmodal pdfguide-modal">
      <div className="pvdialog pdfguide" role="dialog" aria-modal="true" aria-labelledby={`${uid}-h`} ref={box}>
        <div className="pvhead">
          <h2 className="pdfguide-title" id={`${uid}-h`}>
            {t("pdfguide.title")}
          </h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={onClose}>
            {t("pdfguide.close")}
          </button>
        </div>
        <div className="pdfguide-body">
          <p>{t("pdfguide.body")}</p>
          <p className="fsmall">{t(HINT[browserKind(ua)])}</p>
          <label className="pdfguide-again">
            <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> {t("pdfguide.again")}
          </label>
        </div>
        <div className="pvfoot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t("pdfguide.cancel")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onPrint(again)}>
            {t("pdfguide.open")}
          </button>
        </div>
      </div>
    </div>
  );
}
