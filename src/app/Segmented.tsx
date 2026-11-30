import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export interface SegmentedItem<T extends string> {
  id: T;
  label: ReactNode;
  testId?: string;
}

interface Props<T extends string> {
  /** radiogroup: a one-of-n choice (template switch). tablist: switches a panel (inspector, phone pane). */
  kind: "radiogroup" | "tablist";
  label: string;
  items: SegmentedItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** tablist only: tab ids are `${idPrefix}-${id}`. */
  idPrefix?: string;
  /** tablist only: the id of the panel each tab controls. */
  panelId?: (id: T) => string;
  /** Fill the width, segments of equal size. */
  full?: boolean;
  testId?: string;
}

/** The one segmented control (brief v10.1 part C): 32 px, 28 px segments, arrow keys move and select. */
export function Segmented<T extends string>(p: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabs = p.kind === "tablist";
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = p.items.length;
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % n;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    const item = p.items[next];
    if (!item) return;
    p.onChange(item.id);
    refs.current[next]?.focus();
  };
  return (
    <div className="seg" data-full={p.full ? "true" : undefined} role={p.kind} aria-label={p.label} data-testid={p.testId}>
      {p.items.map((it, i) => {
        const on = it.id === p.value;
        const common = {
          type: "button" as const,
          className: "seg-item",
          tabIndex: on ? 0 : -1,
          "data-testid": it.testId,
          onClick: () => p.onChange(it.id),
          onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => move(e, i),
          ref: (el: HTMLButtonElement | null) => {
            refs.current[i] = el;
          },
        };
        return tabs ? (
          <button key={it.id} {...common} role="tab" id={`${p.idPrefix ?? "seg"}-${it.id}`} aria-selected={on} aria-controls={p.panelId?.(it.id)}>
            {it.label}
          </button>
        ) : (
          <button key={it.id} {...common} role="radio" aria-checked={on}>
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
