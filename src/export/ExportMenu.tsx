import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useT } from "../i18n/index.ts";
import type { Resume } from "../resume/model.ts";
import { downloadMarkdown, printWithTitle } from "./ExportButtons.tsx";
import { PdfGuideDialog } from "./PdfGuideDialog.tsx";
import { usePdfGuideMemory } from "./pdfGuideMemory.ts";
import "../styles/print.css";

interface Props {
  resume: Resume;
  lang: "en" | "zh";
  pages: number;
  /** Disabled (with the reason elsewhere on the page, named by `describedBy`) while red items are open. */
  blocked: boolean;
  describedBy?: string;
  /** The tooltip while blocked; the editor keeps the old text. */
  reason?: string;
}

/** The result page's 导出 / Export menu: Save as PDF (opens the PDF guide) and Download Markdown. */
export function ExportMenu({ resume, lang, pages, blocked, describedBy, reason }: Props) {
  const t = useT();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const { skip, setSkip } = usePdfGuideMemory();
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) items.current[0]?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const closeMenu = (focus: boolean) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const closeGuide = () => {
    flushSync(() => setGuide(false));
    trigger.current?.focus();
  };
  const onItemKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = items.current.length;
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
      items.current[next]?.focus();
    }
  };
  const pagesHint = (pages === 1 ? t("res.menu.page1") : t("res.menu.pages").replace("{n}", String(pages)));
  const pdfName = t("flow.export.pdf");
  const mdName = t("flow.export.md");
  return (
    <div className="export-wrap" ref={wrap}>
      <button
        type="button"
        ref={trigger}
        className="btn btn-primary"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-describedby={blocked ? describedBy : undefined}
        title={blocked ? (reason ?? t("flow.export.reason")) : undefined}
        disabled={blocked}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !blocked) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {t("res.export")}
        <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="export-menu" id={menuId} role="menu" data-testid="export-menu" aria-label={t("res.export")}>
          <button
            type="button"
            role="menuitem"
            data-testid="export-pdf"
            aria-label={pdfName}
            ref={(el) => {
              items.current[0] = el;
            }}
            onKeyDown={(e) => onItemKey(e, 0)}
            onClick={() => {
              setOpen(false);
              if (skip) {
                trigger.current?.focus();
                printWithTitle(lang);
              } else setGuide(true);
            }}
          >
            <span>{pdfName}</span>
            <small>{pagesHint}</small>
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="export-md"
            aria-label={mdName}
            ref={(el) => {
              items.current[1] = el;
            }}
            onKeyDown={(e) => onItemKey(e, 1)}
            onClick={() => {
              closeMenu(true);
              downloadMarkdown(resume, lang);
            }}
          >
            <span>{mdName}</span>
            <small>.md</small>
          </button>
        </div>
      ) : null}
      {guide ? (
        <PdfGuideDialog
          onClose={closeGuide}
          onPrint={(dontAsk) => {
            if (dontAsk) setSkip(true);
            closeGuide();
            printWithTitle(lang);
          }}
        />
      ) : null}
    </div>
  );
}
