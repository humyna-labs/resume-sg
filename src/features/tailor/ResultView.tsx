import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { unresolvedCount } from "../../ai/factCheck.ts";
import type { Decision, Finding, TailorOutput } from "../../ai/types.ts";
import type { StrKey } from "../../i18n/en.ts";
import { useT } from "../../i18n/index.ts";
import type { Resume } from "../../resume/model.ts";
import { TEMPLATES } from "../../templates/index.ts";
import type { TemplateId } from "../../templates/index.ts";
import { PAGE_H, PAGE_W } from "../../layout/pageFit.ts";
import { Segmented } from "../../app/Segmented.tsx";
import { ExportMenu } from "../../export/ExportMenu.tsx";
import { TemplateView } from "../templates/TemplateView.tsx";
import { toResume } from "./apply.ts";
import { MatchPanel } from "./MatchPanel.tsx";
import type { MatchPanelProps } from "./MatchPanel.tsx";
import type { OutputLang, TailorMode } from "../../ai/tailor.ts";
import type { CheckCounts, CheckKind } from "../../examples/checkCounts.ts";

export interface ResultSnapshot {
  originalLen: number;
  jdLen: number;
  lang: OutputLang;
  mode: TailorMode;
  modelName: string;
}

type TabId = "check" | "changes" | "notIncluded" | "match";
type T = (key: StrKey) => string;

const fill = (s: string, n: number): string => s.replace("{n}", String(n));
const fmt = (n: number): string => n.toLocaleString("en-US");

export const TPL_KEY: Record<TemplateId, StrKey> = { classic: "flow.tpl.classic", modern: "flow.tpl.modern" };
export const MODE_KEY: Record<TailorMode, StrKey> = {
  balanced: "flow.mode.balanced",
  "results-first": "flow.mode.results",
  "career-change": "flow.mode.career",
};

const SECTION_KEY: Record<string, StrKey> = {
  basics: "flow.w.basics",
  summary: "flow.w.summary",
  experience: "flow.w.experience",
  projects: "flow.w.projects",
  education: "flow.w.education",
  certificates: "flow.w.certificates",
  skills: "flow.w.skills",
  extras: "flow.w.extras",
  languages: "flow.w.languages",
  notIncluded: "flow.w.notIncluded",
};

/** "experience[0].bullets[3]" -> "Harborline · bullet 4". Plain text. */
function whereLabel(where: string, out: TailorOutput, t: T): string {
  const m = /^([A-Za-z]+)(?:\[(\d+)\])?(.*)$/.exec(where);
  if (!m) return where;
  const section = m[1] as string;
  const idx = m[2] === undefined ? null : Number(m[2]);
  const rest = m[3] ?? "";
  const parts: string[] = [];
  parts.push(SECTION_KEY[section] ? t(SECTION_KEY[section] as StrKey) : section);
  if (idx !== null) {
    const r = out.resume;
    const name =
      section === "experience" ? r.experience[idx]?.company
      : section === "projects" ? r.projects[idx]?.name
      : section === "education" ? r.education[idx]?.school
      : section === "skills" ? r.skills[idx]?.name
      : section === "extras" ? r.extras[idx]?.heading
      : undefined;
    parts.push(name && name !== "" ? name : String(idx + 1));
  }
  const b = /bullets\[(\d+)\]/.exec(rest);
  if (b) parts.push(fill(t("flow.w.bullet"), Number(b[1]) + 1));
  const it = /(?:items|tech)\[(\d+)\]/.exec(rest);
  if (it) parts.push(fill(t("flow.w.item"), Number(it[1]) + 1));
  const f = /^\.([A-Za-z]+)$/.exec(rest);
  if (f) parts.push(f[1] as string);
  return parts.join(" · ");
}

const COUNT_KINDS: { id: CheckKind; label: StrKey }[] = [
  { id: "entries", label: "ex.kind.entries" },
  { id: "numbers", label: "ex.kind.numbers" },
  { id: "dates", label: "ex.kind.dates" },
  { id: "orgs", label: "ex.kind.orgs" },
];

const KIND_KEY: Record<Finding["kind"], StrKey> = {
  source: "flow.f.source",
  number: "flow.f.number",
  unsourced: "flow.f.unsourced",
  date: "flow.f.date",
  basics: "flow.f.basics",
  item: "flow.f.item",
  coverage: "flow.f.coverage",
  translated: "flow.translated",
  name: "mask.name.wrote",
};

function FindingRow({
  f,
  decision,
  out,
  onDecide,
  onAddName,
  readOnly,
}: {
  f: Finding;
  decision: Decision | undefined;
  out: TailorOutput;
  onDecide: (id: string, d: Decision | null) => void;
  onAddName?: (f: Finding) => void;
  /** The example page: the finding is shown, its actions are not. */
  readOnly?: boolean;
}) {
  const t = useT();
  const red = f.level === "red";
  const nameLine = !red && f.kind === "name";
  const addable = !red && f.kind === "coverage";
  const nameNote = !red && f.kind === "basics";
  const translated = !red && f.kind === "translated";
  const tooShort = !red && f.kind === "source";
  const elsewhere = !red && (f.kind === "date" || f.kind === "number");
  const removable = red || elsewhere || tooShort || f.kind === "item";
  const status: StrKey | null = decision === "removed" ? "flow.status.removed" : decision === "kept" ? "flow.status.kept" : decision === "added" ? "flow.status.added" : null;
  return (
    <div className={`ffind ${red ? "red" : "amber"}${status ? " done" : ""}`} data-finding-id={f.id}>
      <div className="find-kind" data-testid="finding-kind">
        <span aria-hidden="true">{red ? "✕" : "◐"}</span>
        {nameLine ? t("mask.name.wrote").replace("{name}", () => f.value) : translated ? t("res.kind.translated") : t(nameNote ? "flow.f.name" : elsewhere ? "flow.f.elsewhere" : tooShort ? "flow.f.sourceShort" : KIND_KEY[f.kind])}
      </div>
      {nameLine ? null : (
        <p className="find-text">
          <mark>{f.value}</mark>
        </p>
      )}
      <div className="fsmall">
        {t("flow.where")}
        {whereLabel(f.where, out, t)}
      </div>
      {readOnly ? null : status ? (
        <div className="facts">
          <span className="fstatus">{t(status)}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDecide(f.id, null)}>
            {t("flow.undo")}
          </button>
        </div>
      ) : removable ? (
        <div className="facts">
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => onDecide(f.id, "removed")}>
            {t("flow.remove")}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDecide(f.id, "kept")}>
            {t(red ? "flow.keep" : "flow.keepOk")}
          </button>
        </div>
      ) : nameLine ? (
        <div className="facts">
          <button type="button" className="btn btn-sm btn-secondary" data-testid="finding-add-name" onClick={() => onAddName?.(f)}>
            {t("mask.name.add")}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDecide(f.id, "kept")}>
            {t("flow.keepOk")}
          </button>
        </div>
      ) : nameNote || translated ? (
        <div className="facts">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDecide(f.id, "kept")}>
            {t("flow.keepOk")}
          </button>
        </div>
      ) : addable ? (
        <div className="facts">
          <button type="button" className="btn btn-sm btn-secondary" data-testid="finding-add" onClick={() => onDecide(f.id, "added")}>
            {t("flow.add")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function OriginalLines({ out }: { out: TailorOutput }) {
  const t = useT();
  const r = out.resume;
  const rows: { head: string; source: string }[] = [
    ...r.experience.map((e) => ({ head: [e.company, e.title].filter(Boolean).join(" · "), source: e.source })),
    ...r.projects.map((p) => ({ head: p.name, source: p.source })),
    ...r.education.map((e) => ({ head: [e.school, e.degree].filter(Boolean).join(" · "), source: e.source })),
    ...r.certificates.map((c) => ({ head: c.text, source: c.source })),
  ];
  return (
    <section className="forig" data-testid="original-lines" aria-labelledby="forig-title">
      <h3 id="forig-title">{t("flow.orig.title")}</h3>
      <p className="fsmall">{t("flow.orig.help")}</p>
      <ul>
        {rows.map((row, i) => (
          <li key={i}>
            <span className="forig-new">{row.head}</span>
            <span className="forig-src">{row.source}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The number of rendered A4 pages in the preview, kept up to date as the preview changes. */
function usePages(target: RefObject<HTMLElement | null>): number {
  const [pages, setPages] = useState(1);
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const count = () => setPages(Math.max(1, el.querySelectorAll("[data-page]").length));
    count();
    const mo = new MutationObserver(count);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [target]);
  return pages;
}

export interface ResultProps {
  output: TailorOutput;
  shown: TailorOutput;
  findings: Finding[];
  decisions: Record<string, Decision>;
  onDecide: (id: string, d: Decision | null) => void;
  crossLang: boolean;
  snapshot: ResultSnapshot;
  /** A prepared example result (resume-sg#21): labelled, no AI call was made. */
  example?: boolean;
  tpl: TemplateId;
  onTemplate: (id: TemplateId) => void;
  onEditInput: () => void;
  onEditResult: (r: Resume) => void;
  /** Still over two pages after nothing more could move. */
  over: boolean;
  onPutBack: (source: string) => void;
  match: MatchPanelProps;
  /** "Add to the name table" on a name line of the Check tab (resume-sg#49). */
  onAddName?: (f: Finding) => void;
  /** The example page (resume-sg#89): a read-only result with live check counts; the example bar holds the actions. */
  exampleView?: { counts: CheckCounts };
}

const decisionOpen = (d: Decision | undefined): boolean => d !== "removed" && d !== "kept" && d !== "added";

const NARROW = "(max-width: 1023px)";
const isNarrow = (): boolean => typeof window.matchMedia === "function" && window.matchMedia(NARROW).matches;

/** True below 1024 px; follows the media change. Without matchMedia (tests, old browsers) the wide layout is used. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(isNarrow);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(NARROW);
    const on = () => setNarrow(mql.matches);
    on();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", on);
      return () => mql.removeEventListener("change", on);
    }
    mql.addListener?.(on);
    return () => mql.removeListener?.(on);
  }, []);
  return narrow;
}

/** The scale (at most 1) that fits the A4 paper into the element's width; stays 1 where nothing is laid out (jsdom, hidden pane). */
function useFitScale(el: RefObject<HTMLElement | null>): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    const fit = () => {
      if (node.clientWidth > 0) setScale(Math.min(1, node.clientWidth / PAGE_W));
    };
    fit();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    ro?.observe(node);
    return () => ro?.disconnect();
  }, [el]);
  return scale;
}

type PhoneId = "resume" | "check" | "changes" | "more";

export function ResultView(p: ResultProps) {
  const t = useT();
  const uid = useId();
  const [tab, setTab] = useState<TabId>("check");
  const [showDoc, setShowDoc] = useState(true); // below 1024 px the single pane starts on the resume
  const narrow = useNarrow();
  const stageRef = useRef<HTMLDivElement>(null);
  const pages = usePages(stageRef);
  const previewRef = useRef<HTMLDivElement>(null);
  const scale = useFitScale(previewRef);
  const resume = useMemo(() => toResume(p.shown), [p.shown]);
  const open = unresolvedCount(p.findings, p.decisions);
  const red = p.findings.filter((f) => f.level === "red");
  const translatedF = p.findings.filter((f) => f.level === "amber" && f.kind === "translated");
  const notFound = p.findings.filter((f) => f.level === "amber" && f.kind !== "coverage" && f.kind !== "translated");
  // Green only when nothing but the Translated lines (and, cross-language, the name note) is left to look at.
  const allClear = open === 0 && p.findings.every((f) => f.level === "red" || f.kind === "translated" || f.kind === "name" || (p.crossLang && f.kind === "basics"));
  const amberOpen = p.findings.filter((f) => f.level === "amber" && decisionOpen(p.decisions[f.id])).length;
  const missing = p.findings.filter((f) => f.level === "amber" && f.kind === "coverage");
  const capsule = (id: TabId): { count: ReactNode; tone: "red" | "ok" | "neutral" } =>
    id === "check" ? { count: open > 0 ? open : "✓", tone: open > 0 ? "red" : "neutral" }
    : id === "changes" ? { count: p.output.changes.length, tone: "neutral" }
    : id === "notIncluded" ? { count: p.shown.notIncluded.length, tone: "neutral" }
    : { count: null, tone: "neutral" };
  const withCount = (label: string, id: TabId): ReactNode => {
    const c = capsule(id);
    return (
      <>
        {label}
        {c.count === null ? null : (
          <span className="seg-count" data-tone={c.tone} data-testid={`count-${id}`}>
            {c.count}
          </span>
        )}
      </>
    );
  };
  const TAB_LABEL: Record<TabId, StrKey> = { check: "res.tab.check", changes: "res.tab.changes", notIncluded: "res.tab.notIncluded", match: "res.tab.match" };
  const tabItems = (ids: TabId[]) => ids.map((id) => ({ id, label: withCount(t(TAB_LABEL[id]), id) }));
  const ex = p.exampleView;
  const row = (f: Finding) => <FindingRow key={f.id} f={f} decision={p.decisions[f.id]} out={p.output} onDecide={p.onDecide} onAddName={p.onAddName} readOnly={ex !== undefined} />;

  const facts = [
    `${t("flow.sum.resume")} ${fmt(p.snapshot.originalLen)} ${t("flow.chars")}`,
    `${t("flow.sum.jd")} ${fmt(p.snapshot.jdLen)} ${t("flow.chars")}`,
    p.snapshot.lang === "zh" ? t("tpl.chinese") : t("tpl.english"),
    t(MODE_KEY[p.snapshot.mode]),
    p.example || ex ? "" : p.snapshot.modelName,
  ]
    .filter((x) => x !== "")
    .join(" · ");

  const docId = `${uid}-doc`;
  const panelId = "ftabpanel";
  const reasonId = `${uid}-reason`;
  const reason = fill(t(open === 1 ? "res.reason1" : "res.reason"), open);
  const pageText = pages === 1 ? t("res.page1") : fill(t("res.pages"), pages);
  const phone: PhoneId = showDoc ? "resume" : tab === "notIncluded" || tab === "match" ? "more" : tab;
  const phoneTo = (id: PhoneId) => {
    if (id === "resume") return setShowDoc(true);
    setShowDoc(false);
    if (id === "more") setTab(tab === "notIncluded" || tab === "match" ? tab : "notIncluded");
    else setTab(id);
  };
  const docHidden = narrow && !showDoc;
  const inspHidden = narrow && showDoc;
  const tabId = (id: TabId) => (narrow ? (id === "notIncluded" || id === "match" ? `${uid}-more-${id}` : `${uid}-phone-${id}`) : `${uid}-tab-${id}`);

  return (
    <>
      <header className="result-header" data-testid="result-header">
        <div className="result-title">
          <h2>{t(ex ? "ex.result" : "res.title")}</h2>
          <p className="result-meta">
            {ex ? (
              <span className="result-tag example-tag" data-testid="example-meta-tag">
                {t("flow.example.result")}
              </span>
            ) : p.example ? (
              <span className="result-tag" role="status" data-testid="example-label">
                {t("flow.example.result")}
              </span>
            ) : (
              <span className="result-tag">{t("flow.aiLabel")}</span>
            )}
            <span>{facts}</span>
          </p>
        </div>
        {ex ? null : (
        <div className="result-side">
          <div className="result-actions">
            <button type="button" className="btn btn-secondary" onClick={p.onEditInput}>
              {t("res.editInput")}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => p.onEditResult(resume)}>
              {t("flow.editResult")}
            </button>
            <ExportMenu resume={resume} lang={p.snapshot.lang} pages={pages} blocked={open > 0} describedBy={reasonId} reason={reason} />
          </div>
          {open > 0 ? (
            <p className="result-reason" id={reasonId}>
              {reason}
            </p>
          ) : null}
        </div>
        )}
      </header>
      {narrow ? (
        <Segmented
          kind="tablist"
          label={t("res.phoneTabs")}
          full
          idPrefix={`${uid}-phone`}
          panelId={(id) => (id === "resume" ? docId : panelId)}
          value={phone}
          onChange={phoneTo}
          items={[
            { id: "resume" as PhoneId, label: t("res.phone.resume") },
            { id: "check" as PhoneId, label: withCount(t("res.tab.check"), "check") },
            { id: "changes" as PhoneId, label: withCount(t("res.tab.changes"), "changes") },
            { id: "more" as PhoneId, label: t("res.phone.more") },
          ]}
        />
      ) : null}
      <div className="result-grid" data-testid="tailor-result">
        <section className="pane doc-pane" id={docId} role={narrow ? "tabpanel" : undefined} aria-labelledby={narrow ? `${uid}-phone-resume` : undefined} hidden={docHidden}>
          <div className="card-head" data-testid="tailor-toolbar">
            <Segmented
              kind="radiogroup"
              label={t("tpl.switchLabel")}
              value={p.tpl}
              onChange={p.onTemplate}
              items={TEMPLATES.map((x) => ({ id: x.id, label: t(TPL_KEY[x.id]) }))}
            />
            <span className="pane-meta" data-testid={ex ? "example-pagecount" : "page-count"}>
              {" "}
              {pageText}
            </span>
          </div>
          <div className="doc-canvas">
            {open > 0 ? (
              <p className="print-notice" data-print-notice>
                {t("flow.printNotice")}
              </p>
            ) : null}
            {p.over ? (
              <p className="field-error fwarn" role="status">
                {t("flow.overTwo")}
              </p>
            ) : null}
            <div className="preview fpreview" data-testid="resume-preview" data-template={p.tpl} ref={previewRef}>
              <div className="paper-fit" style={{ zoom: scale }}>
                {ex ? (
                  <span className="paper-label" data-testid="example-paper-label">
                    {t("ex.paperLabel")}
                  </span>
                ) : null}
                <div className="tpl-stage" ref={stageRef}>
                  <TemplateView id={p.tpl} resume={resume} lang={p.snapshot.lang} />
                  {Array.from({ length: pages - 1 }, (_, i) => (
                    <i key={i} className="page-guide" data-page-guide aria-hidden="true" style={{ top: PAGE_H * (i + 1) + 24 * i }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
        <aside className="pane inspector" data-testid="inspector" hidden={inspHidden}>
          {narrow ? null : (
            <div className="card-head">
              <Segmented kind="tablist" label={t("res.tabs")} full idPrefix={`${uid}-tab`} panelId={() => panelId} value={tab} onChange={setTab} items={tabItems(["check", "changes", "notIncluded", "match"])} />
            </div>
          )}
          <div className="insp-body" id={panelId} role="tabpanel" aria-labelledby={tabId(tab)} hidden={inspHidden}>
            {narrow && phone === "more" ? (
              <Segmented kind="tablist" label={t("res.moreTabs")} full idPrefix={`${uid}-more`} panelId={() => panelId} value={tab} onChange={setTab} items={tabItems(["notIncluded", "match"])} />
            ) : null}
            {tab === "check" && ex ? (
              <div className="ex-check-panel" data-testid="example-factcheck" data-tone={open > 0 ? "red" : "green"}>
                {open > 0 ? (
                  <div className="insp-summary" data-testid="inspector-summary" data-tone="red">
                    <span aria-hidden="true">✕</span>
                    {fill(t("ex.sum.red"), open)}
                  </div>
                ) : (
                  <div className="insp-summary ex-ok" data-testid="inspector-summary" data-tone="ok">
                    <span aria-hidden="true">✓</span>
                    {t("ex.ok")}
                  </div>
                )}
                {red.map(row)}
                {translatedF.length > 0 ? (
                  <section className="fgroup" data-testid="finding-group-translated">
                    <h3 className="fsub">{t("flow.translated")}</h3>
                    {translatedF.map(row)}
                  </section>
                ) : null}
                {notFound.length > 0 ? (
                  <section className="fgroup" data-testid="finding-group-notfound">
                    <h3 className="fsub">{t("flow.notFound")}</h3>
                    {notFound.map(row)}
                  </section>
                ) : null}
                <ul className="ex-counts">
                  {COUNT_KINDS.map((k) => (
                    <li key={k.id}>
                      <span>{t(k.label)}</span>
                      <b data-testid={`example-count-${k.id}`} data-tone={ex.counts[k.id].found < ex.counts[k.id].checked ? "red" : "ok"}>
                        {ex.counts[k.id].found} / {ex.counts[k.id].checked}
                      </b>
                    </li>
                  ))}
                </ul>
                <p className="fsmall ex-count-note" data-testid="example-count-note">
                  {t("ex.countNote")}
                </p>
              </div>
            ) : tab === "check" ? (
              <>
                <div className="insp-summary" data-testid="inspector-summary" data-tone={open > 0 ? "red" : amberOpen > 0 ? "amber" : "neutral"}>
                  <span aria-hidden="true">{open > 0 ? "✕" : amberOpen > 0 ? "◐" : "✓"}</span>
                  {open > 0 ? fill(t("res.sum.red"), open) : amberOpen > 0 ? fill(t(amberOpen === 1 ? "res.sum.amber1" : "res.sum.amber"), amberOpen) : t("res.sum.ok")}
                </div>
                {red.map(row)}
                {allClear ? <p className="fpassed">✓ {t(p.crossLang ? "flow.greenCross" : "flow.green")}</p> : null}
                {translatedF.length > 0 ? (
                  <section className="fgroup" data-testid="finding-group-translated">
                    <h3 className="fsub">{t("flow.translated")}</h3>
                    {translatedF.map(row)}
                  </section>
                ) : null}
                {notFound.length > 0 ? (
                  <section className="fgroup" data-testid="finding-group-notfound">
                    <h3 className="fsub">{t("flow.notFound")}</h3>
                    <p className="fsmall">{t("flow.notFoundHelp")}</p>
                    {notFound.map(row)}
                  </section>
                ) : null}
                {missing.length > 0 ? (
                  <section className="fgroup" data-testid="finding-group-missing">
                    <h3 className="fsub">{t("flow.possibly")}</h3>
                    <p className="fsmall">{t("flow.possiblyHelp")}</p>
                    {missing.map(row)}
                  </section>
                ) : null}
                <p className="fsmall">{t("flow.exportNote")}</p>
                {p.crossLang ? <OriginalLines out={p.shown} /> : null}
              </>
            ) : tab === "changes" ? (
              p.output.changes.length === 0 ? (
                <p className="fsmall">{t("flow.noChanges")}</p>
              ) : (
                <ul className="flist">
                  {p.output.changes.map((c, i) => (
                    <li key={i}>
                      <b>{c.where}</b> {c.what}
                    </li>
                  ))}
                </ul>
              )
            ) : tab === "match" ? (
              <MatchPanel {...p.match} />
            ) : p.shown.notIncluded.length === 0 ? (
              <p className="fsmall">{t("flow.noneLeft")}</p>
            ) : (
              <>
                <p className="fsmall">{t("flow.notIncludedHelp")}</p>
                <ul className="flist">
                  {p.shown.notIncluded.map((n, i) => (
                    <li key={i}>
                      {n.source}{" "}
                      {ex === undefined ? (
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => p.onPutBack(n.source)}>
                          {t("flow.putBack")}
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
