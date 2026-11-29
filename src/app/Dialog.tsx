import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]";

export interface DialogProps {
  /** Heading text (alert style). Ignored when `header` is given. */
  title?: ReactNode;
  /** Sheet style: a custom header row; it receives the id the dialog is labelled by. */
  header?: (headingId: string) => ReactNode;
  /** "alert" (default, 420 px) or "sheet" (the larger template preview). */
  variant?: "alert" | "sheet";
  /** alertdialog (default for confirms) or dialog (the PDF guide, the preview). */
  role?: "alertdialog" | "dialog";
  className?: string;
  children?: ReactNode;
  /** Footer: the Cancel / main pair, unless `footer` replaces it. */
  cancel?: { label: string; testId?: string };
  main?: { label: string; testId?: string };
  /** The main button is a destructive action: red, and the first focus is on Cancel. */
  destructive?: boolean;
  /** Replaces the Cancel / main pair (the sheet's note and button). */
  footer?: ReactNode;
  onCancel: () => void;
  onConfirm?: () => void;
  /** CSS selector inside the dialog that gets the first focus; default: Cancel (destructive) or the main button. */
  focusSelector?: string;
  /** Where the focus goes on close; default: the element that had focus when the dialog opened. */
  returnFocus?: () => HTMLElement | null;
}

/**
 * The one dialog shell: every confirm, the PDF guide, the key question and the template preview.
 * Esc and Cancel call onCancel; Tab stays inside; focus returns to the opener on close.
 */
export function Dialog(p: DialogProps) {
  const uid = useId();
  const headingId = `${uid}-h`;
  const box = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const cancelFn = useRef(p.onCancel);
  const returnFn = useRef(p.returnFocus);
  useEffect(() => {
    cancelFn.current = p.onCancel;
    returnFn.current = p.returnFocus;
  });

  useLayoutEffect(() => {
    opener.current = document.activeElement;
    const root = box.current;
    const pick = p.focusSelector ? root?.querySelector<HTMLElement>(p.focusSelector) : null;
    (pick ?? (p.destructive ? cancelRef.current : mainRef.current) ?? cancelRef.current)?.focus();
    return () => {
      const target = returnFn.current ? returnFn.current() : (opener.current as HTMLElement | null);
      const now = document.activeElement;
      // Focus was lost with the dialog (or is still in it): give it back. If something else took it (a step heading), leave it.
      if (target && target.isConnected && typeof target.focus === "function" && (!now || now === document.body || root?.contains(now))) target.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelFn.current();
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

  const sheet = p.variant === "sheet";
  return (
    <div className={`dlg-scrim${sheet ? " dlg-scrim-sheet" : ""}`}>
      <div
        className={`dlg ${sheet ? "dlg-sheet" : "dlg-alert"}${p.className ? ` ${p.className}` : ""}`}
        role={p.role ?? "alertdialog"}
        aria-modal="true"
        aria-labelledby={headingId}
        ref={box}
      >
        {p.header ? (
          <div className="dlg-head">{p.header(headingId)}</div>
        ) : (
          <h2 className="dlg-title" id={headingId}>
            {p.title}
          </h2>
        )}
        {p.children !== undefined ? <div className="dlg-body">{p.children}</div> : null}
        {p.footer !== undefined ? (
          <div className="dlg-foot">{p.footer}</div>
        ) : (
          <div className="dlg-foot">
            <button type="button" ref={cancelRef} className="btn btn-secondary" data-testid={p.cancel?.testId} onClick={p.onCancel}>
              {p.cancel?.label}
            </button>
            <button
              type="button"
              ref={mainRef}
              className={`btn ${p.destructive ? "btn-danger" : "btn-primary"}`}
              data-testid={p.main?.testId}
              onClick={p.onConfirm}
            >
              {p.main?.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
