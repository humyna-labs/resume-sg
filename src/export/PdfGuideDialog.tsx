import { useState } from "react";
import { Dialog } from "../app/Dialog.tsx";
import { useT } from "../i18n/index.ts";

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

/** In-page explanation shown before the browser's print window, on the shared dialog shell. */
export function PdfGuideDialog({ onPrint, onClose }: Props) {
  const t = useT();
  const [again, setAgain] = useState(false);
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return (
    <Dialog
      role="dialog"
      className="pdfguide"
      title={t("pdfguide.title")}
      cancel={{ label: t("pdfguide.cancel") }}
      main={{ label: t("pdfguide.open") }}
      onCancel={onClose}
      onConfirm={() => onPrint(again)}
    >
      <p>{t("pdfguide.body")}</p>
      <p className="dlg-hint">
        <span aria-hidden="true">ⓘ</span>
        <span>{t(HINT[browserKind(ua)])}</span>
      </p>
      <label className="pdfguide-again">
        <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> {t("pdfguide.again")}
      </label>
    </Dialog>
  );
}
