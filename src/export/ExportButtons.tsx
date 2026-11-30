import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useT } from "../i18n/index.ts";
import type { Resume } from "../resume/model.ts";
import { toMarkdown } from "./markdown.ts";
import { PdfGuideDialog } from "./PdfGuideDialog.tsx";
import { usePdfGuideMemory } from "./pdfGuideMemory.ts";
import "../styles/print.css";

/** Saves the Markdown of the resume as resume-en.md / resume-zh.md. */
export function downloadMarkdown(resume: Resume, lang: "en" | "zh"): void {
  const blob = new Blob([toMarkdown(resume, lang)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `resume-${lang}.md`;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 250);
}

/** Prints with a neutral document title (no name in the browser history); the old title returns after printing or on error. */
export function printWithTitle(lang: "en" | "zh"): void {
  const old = document.title;
  let done = false;
  const restore = () => {
    if (done) return;
    done = true;
    window.removeEventListener("afterprint", restore);
    document.title = old;
  };
  document.title = `resume-${lang}`;
  window.addEventListener("afterprint", restore);
  try {
    window.print();
  } catch {
    restore();
  }
}

/** "Save as PDF" (the print dialog) and "Download Markdown". Both are disabled while `open` red items remain. */
export function ExportButtons({ resume, lang, open = 0 }: { resume: Resume; lang: "en" | "zh"; open?: number }) {
  const t = useT();
  const reasonId = useId();
  const blocked = open > 0;
  const [guide, setGuide] = useState(false);
  const { skip, setSkip } = usePdfGuideMemory(); // in memory only (held by the App): false again after a reload
  const btn = useRef<HTMLButtonElement>(null);
  const close = () => {
    flushSync(() => setGuide(false));
    btn.current?.focus();
  };
  const reason = t("flow.export.reason");
  const props = { disabled: blocked, title: blocked ? reason : undefined, "aria-describedby": blocked ? reasonId : undefined } as const;
  return (
    <>
      <button type="button" className="btn btn-sm btn-secondary" {...props} ref={btn} onClick={() => (skip ? printWithTitle(lang) : setGuide(true))}>
        {t("flow.export.pdf")}
      </button>
      {guide ? (
        <PdfGuideDialog
          onClose={close}
          onPrint={(dontAsk) => {
            if (dontAsk) setSkip(true);
            close();
            printWithTitle(lang);
          }}
        />
      ) : null}
      <button type="button" className="btn btn-sm btn-secondary" {...props} onClick={() => downloadMarkdown(resume, lang)}>
        {t("flow.export.md")}
      </button>
      {blocked ? (
        <span className="fsmall fhint" id={reasonId}>
          {reason}
        </span>
      ) : null}
    </>
  );
}
