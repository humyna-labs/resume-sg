import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { AiConsentLine } from "../../app/AiConsentLine.tsx";
import { AiError } from "../../ai/anthropic.ts";
import { useKeyHealth } from "../../ai/keyHealth.ts";
import { detectLang, factCheck, unresolvedCount } from "../../ai/factCheck.ts";
import { checkMatch, runMatch } from "../../ai/match.ts";
import { MAX_ROWS, MaskInputError, MaskLeftoverError, activeRows, maskInputs, rowProblems, unionRows } from "../../ai/mask.ts";
import type { MaskRow } from "../../ai/mask.ts";
import { TailorCutOffError, TailorInvalidError, runTailor } from "../../ai/tailor.ts";
import type { OutputLang, TailorMode } from "../../ai/tailor.ts";
import { DEFAULT_MODEL, MODEL_CHOICES } from "../../ai/settings.ts";
import type { Decision, Finding, TailorOutput } from "../../ai/types.ts";
import { EXAMPLE_MODEL, SAMPLE_CASES, matchingCase } from "../../examples/index.ts";
import type { SampleCase } from "../../examples/index.ts";
import { Dialog } from "../../app/Dialog.tsx";
import { DeleteDialog } from "../ai-settings/AiSettings.tsx";
import type { StrKey } from "../../i18n/en.ts";
import { useLang, useT } from "../../i18n/index.ts";
import { clearAll, clearSession, clearSessionHolding, loadSession, saveSession } from "../../privacy/sessionStore.ts";
import type { Session } from "../../privacy/sessionStore.ts";
import type { Resume } from "../../resume/model.ts";
import { isRemembered } from "../../security/keyStore.ts";
import { DEFAULT_TEMPLATE, TEMPLATES } from "../../templates/index.ts";
import type { TemplateId } from "../../templates/index.ts";
import { useAiConfig } from "../ai-settings/useAiConfig.ts";
import { initialWizard, JD_MAX_CHARS, RESUME_MAX_CHARS, textProblem, wizardReducer } from "./wizardState.ts";
import type { Step, WizardState } from "./wizardState.ts";
import { ResumeEditor } from "../editor/ResumeEditor.tsx";
import { computeFit } from "./fit.tsx";
import type { Fit } from "./fit.tsx";
import { KeyArea } from "./KeyArea.tsx";
import { PreviewDialog } from "../../export/PreviewDialog.tsx";
import { guessWritten } from "./nameGuess.ts";
import { MaskPreview, NameMaskPanel, NameMaskSummary } from "./NameMask.tsx";
import type { MatchState } from "./MatchPanel.tsx";
import { MODE_KEY, ResultView, TPL_KEY } from "./ResultView.tsx";
import type { ResultSnapshot } from "./ResultView.tsx";

type Phase = "input" | "running" | "result" | "editing";
const MODES: TailorMode[] = ["balanced", "results-first", "career-change"];
const STEP_AT = [0, 2, 20, 40];
const fmt = (n: number): string => n.toLocaleString("en-US");

interface ResultBase {
  original: string;
  jd: string;
  lang: OutputLang;
  mode: TailorMode;
  model: string;
  rows?: MaskRow[];
}

interface ResultState {
  output: TailorOutput;
  findings: Finding[];
  original: string;
  lang: OutputLang;
  snapshot: ResultSnapshot;
  base: ResultBase;
  generatedAt: number;
  match: MatchState | null;
}

type TFn = ReturnType<typeof useT>;

function buildResult(output: TailorOutput, base: ResultBase, generatedAt: number, t: TFn, nameRows: MaskRow[] = []): ResultState {
  const known = MODEL_CHOICES.find((m) => m.value === base.model);
  const modelName = base.model === EXAMPLE_MODEL ? "" : known ? t(known.labelKey).replace(/\s*[（(].*$/, "") : base.model;
  return {
    output,
    findings: factCheck(base.original, output, { outputLang: base.lang, nameRows }),
    original: base.original,
    lang: base.lang,
    snapshot: { originalLen: base.original.length, jdLen: base.jd.length, lang: base.lang, mode: base.mode, modelName },
    base,
    generatedAt,
    match: null,
  };
}

interface Boot {
  wizard: WizardState;
  model: string;
  interrupted: boolean;
  result: ResultState | null;
  decisions: Record<string, Decision>;
  fit: Fit | null;
  rows: MaskRow[];
}

/** What the page starts from: the session of this tab, or empty. A request cut off by a reload is not resumed. */
function boot(uiLang: OutputLang, t: TFn): Boot {
  const empty: Boot = { wizard: initialWizard(uiLang), model: DEFAULT_MODEL, interrupted: false, result: null, decisions: {}, fit: null, rows: [] };
  const s = loadSession();
  if (s === null) return empty;
  try {
    const o = s.options;
    const tpl = TEMPLATES.find((x) => x.id === o.template)?.id ?? DEFAULT_TEMPLATE;
    const interrupted = s.pending === true;
    let result: ResultState | null = null;
    let fit: Fit | null = null;
    if (s.result) {
      const base = s.result.base ?? { original: s.original, jd: s.jd, lang: o.lang, mode: o.mode, model: o.model };
      result = { ...buildResult(s.result.output, base, s.result.generatedAt, t, s.rows ?? []), match: s.result.match ?? null };
      fit = computeFit(result.output, result.findings, s.result.decisions, [], result.original, t("flow.addedHeading"), tpl, result.lang);
    }
    const step: Step = s.step === 5 && (interrupted || result === null) ? 4 : s.step;
    return {
      wizard: { step, original: s.original, jd: s.jd, tpl, lang: o.lang, mode: o.mode },
      model: o.model,
      interrupted,
      result,
      decisions: s.result?.decisions ?? {},
      fit,
      rows: s.rows ?? [],
    };
  } catch {
    clearSession();
    return empty;
  }
}

const SAVE_DELAY_MS = 500;
const nowMs = (): number => Date.now();

function KeyDialog({ onKeep, onDelete }: { onKeep: () => void; onDelete: () => void }) {
  const t = useT();
  return (
    <Dialog
      destructive
      title={t("wz.clearKey.ask")}
      cancel={{ label: t("wz.clearKey.no"), testId: "clear-key-keep" }}
      main={{ label: t("wz.clearKey.yes"), testId: "clear-key-confirm" }}
      onCancel={onKeep}
      onConfirm={onDelete}
    />
  );
}

function Thumb({ id }: { id: TemplateId }) {
  return id === "classic" ? (
    <span className="fthumb" aria-hidden="true">
      <i className="t" />
      <i style={{ width: "80%" }} />
      <i style={{ width: "92%" }} />
      <i style={{ width: "70%" }} />
      <i style={{ width: "86%" }} />
    </span>
  ) : (
    <span className="fthumb m" aria-hidden="true">
      <i className="fband" />
      <i style={{ width: "88%" }} />
      <i style={{ width: "76%" }} />
      <i style={{ width: "82%" }} />
    </span>
  );
}

function Progress({ onCancel, chars }: { onCancel: () => void; chars: number }) {
  const t = useT();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const now = STEP_AT.reduce((acc, at, i) => (elapsed >= at ? i : acc), 0);
  const steps: StrKey[] = ["flow.step.1", "flow.step.2", "flow.step.3", "flow.step.4"];
  return (
    <section className="card fcard fwait wz-card" data-testid="tailor-progress" aria-live="polite">
      <div className="fwait-head">
        <div className="fspin" data-testid="tailor-spinner" aria-hidden="true" />
        <div>
          <h2 className="wz-h" data-testid="step-heading" tabIndex={-1}>{t("flow.wait.title")}</h2>
          <p className="fsmall">
            {t("flow.elapsed").replace("{n}", String(elapsed))} · {t("flow.time")}
          </p>
          <p className="fsmall" data-testid="tailor-chars">
            {chars === 0 ? t("flow.progress.thinking") : t("flow.progress.written").replace("{n}", String(Math.round(chars / 100) * 100))}
          </p>
        </div>
      </div>
      <ol className="fsteps">
        {steps.map((s, i) => {
          const state = i < now ? "done" : i === now ? "now" : "todo";
          return (
            <li key={s} data-state={state}>
              <span className={`fdot ${state}`} aria-hidden="true">
                {state === "done" ? "✓" : ""}
              </span>
              {t(s)}
            </li>
          );
        })}
      </ol>
      <p className="fsmall">{t("flow.wait.estimate")}</p>
      <p className="fnote">{t("flow.wait.note")}</p>
      <div className="frow end">
        <button type="button" className="btn btn-sm btn-secondary" onClick={onCancel}>
          {t("flow.cancel")}
        </button>
      </div>
    </section>
  );
}

function CancelDialog({ title, onKeep, onConfirm }: { title: string; onKeep: () => void; onConfirm: () => void }) {
  const t = useT();
  return (
    <Dialog
      destructive
      title={title}
      cancel={{ label: t("flow.keepWaiting") }}
      main={{ label: t("flow.cancelConfirm"), testId: "cancel-confirm" }}
      onCancel={onKeep}
      onConfirm={onConfirm}
    >
      {t("flow.cancelAsk")}
    </Dialog>
  );
}

const MODE_DESC: Record<TailorMode, StrKey> = {
  balanced: "wz.mode.desc.balanced",
  "results-first": "wz.mode.desc.results",
  "career-change": "wz.mode.desc.career",
};
const STEP_NAME: StrKey[] = ["wz.step.1", "wz.step.2", "wz.step.3", "wz.step.4", "wz.step.5"];
const STEP_NEXT: Partial<Record<Step, StrKey>> = { 1: "wz.next.2", 2: "wz.next.3", 3: "wz.next.4" };

/** Arrow keys move the choice of a radio group; focus follows. */
function arrowKeys(e: KeyboardEvent<HTMLElement>, count: number, current: number, pick: (i: number) => void) {
  const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (dir === 0) return;
  e.preventDefault();
  const next = (current + dir + count) % count;
  pick(next);
  const radios = e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]");
  radios[next]?.focus();
}

export function Stepper({ step, locked, onGo, lead, allDone }: { step: Step; locked: boolean; onGo: (s: Step) => void; lead?: ReactNode; allDone?: boolean }) {
  const t = useT();
  return (
    <ul className="wz-steps" data-testid="wizard-progress" aria-label={t("wz.nav")}>
      {lead ? <li className="wz-lead-pill">{lead}</li> : null}
      {STEP_NAME.map((name, i) => {
        const n = (i + 1) as Step;
        const state = n === step ? "current" : n < step || allDone ? "done" : "todo";
        const dot = <span className="wz-dot" aria-hidden="true">{state === "done" ? "✓" : n}</span>;
        return (
          <li key={name} className={`wz-st ${state}`} data-step={n} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {state === "done" && !locked ? (
              <button type="button" className="wz-st-btn" onClick={() => onGo(n)}>
                {dot}
                <span className="wz-st-label">{t(name)}</span>
              </button>
            ) : (
              <>
                {dot}
                <span className="wz-st-label">{t(name)}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Counter({ id, n, max, over }: { id: string; n: number; max: number; over: boolean }) {
  const t = useT();
  return (
    <span data-testid={id} data-over={over ? "true" : undefined} className={over ? "wz-count over" : "wz-count"}>
      {t("wz.counter").replace("{n}", fmt(n)).replace("{max}", fmt(max))}
    </span>
  );
}

function Footer({ step, nextLabel, ok, hint, onBack, onNext }: {
  step: Step;
  nextLabel: string;
  ok: boolean;
  hint: ReactNode[];
  onBack: () => void;
  onNext: () => void;
}) {
  const t = useT();
  return (
    <>
      <div className="wz-foot" data-testid="step-footer">
        {step > 1 ? (
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            {t("wz.back")}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn btn-primary" data-testid="step-next" disabled={!ok} onClick={onNext}>
          {nextLabel}
        </button>
      </div>
      <div data-testid="generate-hint" className="fhints wz-hint" aria-live="polite">
        {hint}
      </div>
    </>
  );
}

export function TailorFlow() {
  const t = useT();
  const { lang: uiLang } = useLang();
  const [start] = useState(() => boot(uiLang, t));
  const cfg = useAiConfig(start.model);
  const [w, dispatch] = useReducer(wizardReducer, start.wizard);
  const { step, original, jd, tpl, lang: outLang, mode } = w;
  const [phase, setPhase] = useState<Phase>(start.wizard.step === 5 && start.result ? "result" : "input");
  const [interrupted, setInterrupted] = useState(start.interrupted);
  const [askKey, setAskKey] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [askClear, setAskClear] = useState(false);
  const [askSample, setAskSample] = useState<{ c: SampleCase; deep: boolean } | null>(null);
  const exTrigger = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<StrKey | null>(null);
  const [details, setDetails] = useState<{ cause: string; tokens: number | null } | null>(null);
  const [chars, setChars] = useState(0);
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<ResultState | null>(start.result);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(start.decisions);
  const [putBack, setPutBack] = useState<string[]>([]);
  const [fit, setFit] = useState<Fit | null>(start.fit);
  const [rows, setRows] = useState<MaskRow[]>(start.rows);
  const [maskOpen, setMaskOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const saveNow = useRef<(() => void) | null>(null);
  // Key guard notes, shown next to the autosave note: the save was refused, the saved session held the key, the key was removed in another tab.
  const [notSaved, setNotSaved] = useState(false);
  const [keyCleared, setKeyCleared] = useState(false);
  const [otherTab, setOtherTab] = useState(false);
  const [editing, setEditing] = useState<Resume | null>(null);
  const busy = useRef(false);
  const matchBusy = useRef(false);
  const matchCtl = useRef<AbortController | null>(null);
  const [matchRunning, setMatchRunning] = useState(false);
  const [matchAsking, setMatchAsking] = useState(false);
  const [matchError, setMatchError] = useState<StrKey | null>(null);
  // Why nothing was sent because of the name table (invalid row, or a name the masking left): shown next to the button.
  const [block, setBlock] = useState<string | null>(null);
  const [matchBlock, setMatchBlock] = useState<string | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  const uid = useId();
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [tplPrev, setTplPrev] = useState<{ id: TemplateId; opener: HTMLElement } | null>(null);

  const set = (patch: Partial<Omit<WizardState, "step">>) => dispatch({ type: "set", patch });
  const go = (s: Step) => dispatch({ type: "go", step: s });

  const resumeProblem = textProblem(original, RESUME_MAX_CHARS);
  const jdProblem = textProblem(jd, JD_MAX_CHARS);
  const keyMissing = cfg.key.trim() === "";
  // Without a key, texts still equal to a sample case get that case's prepared result (no request).
  const sample = keyMissing ? matchingCase(original, jd) : null;
  // An example result with no key shows the case's prepared analysis (through checkMatch), with no request.
  const exampleCase = result && keyMissing && result.base.model === EXAMPLE_MODEL ? matchingCase(result.base.original, result.base.jd) : null;
  const prepared = useMemo(() => {
    if (!exampleCase) return null;
    const { kept, dropped } = checkMatch(exampleCase.original, exampleCase.jd, exampleCase.match);
    return { output: kept, dropped };
  }, [exampleCase]);
  const keyHealth = useKeyHealth();
  const ready = sample !== null || (resumeProblem === null && jdProblem === null && !keyMissing && cfg.modelOk && keyHealth.state !== "bad");
  const running = phase === "running";
  const active = useMemo(() => activeRows(rows), [rows]);
  // The mask of the current texts, for the counts, the summary and the preview (step 4 only). null: nothing listed, or an input holds a token.
  const masked = useMemo(() => {
    if (step !== 4 || active.length === 0) return null;
    try {
      return maskInputs([original, jd], active);
    } catch {
      return null;
    }
  }, [step, active, original, jd]);
  const maskBlocked = step === 4 && active.length > 0 && masked === null;

  // On every step change the focus moves to the step heading.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // A dialog opened by the same action (the key question after Clear all) keeps the focus it took.
    if (root.current?.querySelector('[aria-modal="true"]')) return;
    root.current?.querySelector<HTMLElement>('[data-testid="step-heading"]')?.focus();
  }, [step, phase]);

  // The browser's leave-page warning, only while a request runs.
  useEffect(() => {
    if (phase !== "running") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  // Autosave to this tab's sessionStorage, debounced; flushed when the page is hidden.
  useEffect(() => {
    const run = () => {
      saveNow.current = null;
      const pristine =
        original === "" && jd === "" && result === null && step === 1 && tpl === DEFAULT_TEMPLATE && mode === "balanced" && cfg.model === DEFAULT_MODEL && rows.length === 0;
      if (pristine) {
        clearSession();
        return;
      }
      const s: Session = { version: 1, savedAt: Date.now(), original, jd, options: { template: tpl, lang: outLang, mode, model: cfg.model }, step };
      if (rows.length > 0) s.rows = rows;
      if (result) s.result = { output: result.output, decisions, generatedAt: result.generatedAt, base: result.base, ...(result.match ? { match: result.match } : {}) };
      if (running) s.pending = true;
      try {
        saveSession(s);
        setNotSaved(false);
      } catch {
        clearSession(); // the text looks like a key or holds the key: never stored
        setNotSaved(true);
      }
    };
    saveNow.current = run;
    const id = setTimeout(run, SAVE_DELAY_MS);
    return () => clearTimeout(id);
  }, [original, jd, tpl, outLang, mode, cfg.model, step, result, decisions, running, rows]);
  useEffect(() => {
    const flush = () => saveNow.current?.();
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  // Deep link `#/app?sample=<id>`: load that case like "Try an example" (same confirm), then drop `sample` from the address.
  useEffect(() => {
    const h = window.location.hash;
    const q = h.indexOf("?");
    if (q === -1) return;
    const params = new URLSearchParams(h.slice(q + 1));
    if (!params.has("sample")) return;
    const id = params.get("sample");
    params.delete("sample");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}${h.slice(0, q)}${rest ? `?${rest}` : ""}`);
    const c = SAMPLE_CASES.find((x) => x.id === id);
    if (!c) return;
    if (original.trim() !== "" || jd.trim() !== "") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is read once on mount
      setAskSample({ c, deep: true });
      return;
    }
    dispatch({ type: "set", patch: { original: c.original, jd: c.jd, mode: c.mode, lang: c.lang } });
    dispatch({ type: "go", step: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The key in memory became a value of at least 20 characters (typed, pasted, changed or read back): a saved session that holds it is removed.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reacts to the key in memory, which lives outside React state */
    if (cfg.key !== "") setOtherTab(false);
    if (clearSessionHolding(cfg.key)) setKeyCleared(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [cfg.key]);

  // The key was removed in another tab (or localStorage was cleared there): clear it here too and stop a running request like Cancel.
  const onKeyRemoved = useRef<() => void>(() => undefined);
  useEffect(() => {
    onKeyRemoved.current = () => {
      cfg.forgetKey();
      stopMatch();
      setMatchError(null);
      if (ctl.current) {
        ctl.current.abort();
        ctl.current = null;
        busy.current = false;
        setAsking(false);
        setPhase("input");
        go(4);
      }
      setOtherTab(true);
    };
  });
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== "jd2cv.apiKey") return;
      if (e.newValue !== null) return;
      if (e.storageArea && e.storageArea !== window.localStorage) return;
      onKeyRemoved.current();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Leaving the page drops the request.
  useEffect(
    () => () => {
      ctl.current?.abort();
      matchCtl.current?.abort();
    },
    [],
  );

  const rowKey = (r: MaskRow): string => r.written.trim().normalize("NFC").toLowerCase();
  const tableRow = (r: MaskRow): number => Math.max(1, rows.findIndex((x) => rowKey(x) === rowKey(r)) + 1);
  const notSentText = (r: MaskRow): string => t("mask.err.notSent").replace("{n}", String(tableRow(r)));
  /** The text of the first row that has content but a problem, or null. */
  function invalidRowText(): string | null {
    const probs = rowProblems(rows);
    const i = rows.findIndex((r, k) => r.written.trim() !== "" && probs[k] !== null);
    if (i === -1) return null;
    return t("mask.err.invalid").replace("{n}", String(i + 1)).replace("{reason}", (probs[i] as { en: string; zh: string })[uiLang]);
  }

  async function generate() {
    if (busy.current || !ready || maskBlocked) return;
    setBlock(null);
    if (!sample) {
      const bad = invalidRowText();
      if (bad !== null) {
        setBlock(bad);
        return;
      }
    }
    busy.current = true;
    setError(null);
    setDetails(null);
    setChars(0);
    setAsking(false);
    setInterrupted(false);
    setMaskOpen(false);
    stopMatch();
    setMatchError(null);
    if (sample) {
      const res = buildResult(sample.output, { original, jd, lang: sample.lang, mode: sample.mode, model: EXAMPLE_MODEL }, nowMs(), t, active);
      setFit(refit(res, {}, [], tpl));
      setResult(res);
      setDecisions({});
      setPutBack([]);
      setPhase("result");
      go(5);
      busy.current = false;
      return;
    }
    setPhase("running");
    go(5);
    const c = new AbortController();
    ctl.current = c;
    const run = { key: cfg.key, model: cfg.model, original, jd, lang: outLang, mode, signal: c.signal, onText: setChars, rows: active };
    try {
      const output = await runTailor(run);
      if (c.signal.aborted) return;
      const res = buildResult(output, { original, jd, lang: outLang, mode, model: cfg.model, ...(active.length > 0 ? { rows: active } : {}) }, nowMs(), t, active);
      setFit(refit(res, {}, [], tpl));
      setResult(res);
      setDecisions({});
      setPutBack([]);
      setPhase("result");
    } catch (e) {
      if (c.signal.aborted) return;
      if (e instanceof TailorCutOffError) {
        setError("flow.err.cutoff");
        setDetails({ cause: "max_tokens", tokens: e.outputTokens });
      } else if (e instanceof MaskLeftoverError) {
        setBlock(notSentText(e.row));
      } else if (e instanceof MaskInputError) {
        setError("mask.err.input");
      } else if (e instanceof TailorInvalidError) {
        setError("flow.err.unreadable");
        setDetails({ cause: e.paths.join(", "), tokens: e.outputTokens });
      } else {
        setError(`ai.msg.${e instanceof AiError ? e.kind : "network"}` as StrKey);
      }
      setPhase("input");
      go(4);
    } finally {
      if (ctl.current === c) {
        ctl.current = null;
        busy.current = false;
      }
    }
  }

  function stopMatch() {
    matchCtl.current?.abort();
    matchCtl.current = null;
    matchBusy.current = false;
    setMatchRunning(false);
    setMatchAsking(false);
  }

  async function generateMatch() {
    if (matchBusy.current || !result) return;
    if (cfg.key.trim() === "") {
      setMatchError("match.err.noKey");
      return;
    }
    setMatchBlock(null);
    const bad = invalidRowText();
    if (bad !== null) {
      setMatchBlock(bad);
      return;
    }
    matchBusy.current = true;
    setMatchError(null);
    setMatchRunning(true);
    const c = new AbortController();
    matchCtl.current = c;
    const { original: orig, jd: jdText } = result.base;
    try {
      const output = await runMatch({ key: cfg.key, model: result.base.model === EXAMPLE_MODEL ? cfg.model : result.base.model, original: orig, jd: jdText, lang: result.lang, signal: c.signal, rows: unionRows(result.base.rows ?? [], active) });
      if (c.signal.aborted) return;
      const { kept, dropped } = checkMatch(orig, jdText, output);
      setResult((r) => (r ? { ...r, match: { output: kept, dropped } } : r));
    } catch (e) {
      if (c.signal.aborted) return;
      if (e instanceof MaskLeftoverError) setMatchBlock(notSentText(e.row));
      else if (e instanceof MaskInputError) setMatchError("mask.err.input");
      else if (e instanceof TailorCutOffError) setMatchError("flow.err.cutoff");
      else if (e instanceof TailorInvalidError) setMatchError("flow.err.unreadable");
      else setMatchError(`ai.msg.${e instanceof AiError ? e.kind : "network"}` as StrKey);
    } finally {
      if (matchCtl.current === c) {
        matchCtl.current = null;
        matchBusy.current = false;
        setMatchRunning(false);
        setMatchAsking(false);
      }
    }
  }

  function confirmCancel() {
    ctl.current?.abort();
    ctl.current = null;
    busy.current = false;
    setAsking(false);
    setPhase("input");
    go(4);
  }

  /** Clear all: this tab's session, and the page back to empty. The remembered key is asked about. */
  function clearEverything(includeKey = false) {
    stopMatch();
    setMatchError(null);
    ctl.current?.abort();
    ctl.current = null;
    busy.current = false;
    clearAll({ includeKey });
    if (includeKey) cfg.forgetKey();
    setNotSaved(false);
    setKeyCleared(false);
    setOtherTab(false);
    dispatch({ type: "reset", lang: uiLang });
    cfg.resetModel();
    setPhase("input");
    setError(null);
    setDetails(null);
    setChars(0);
    setAsking(false);
    setInterrupted(false);
    setResult(null);
    setDecisions({});
    setPutBack([]);
    setFit(null);
    setRows([]);
    setMaskOpen(false);
    setPreview(false);
    setEditing(null);
    setAskKey(includeKey ? false : isRemembered());
  }

  /** "Add to the name table" on a Check-tab line: a row with the original name (guessed from the entry source) and "show as". */
  function addNameRow(f: Finding) {
    if (!result) return;
    const m = /^(experience|education)\[(\d+)\]\.(company|school)$/.exec(f.where);
    const idx = Number(m?.[2] ?? -1);
    const entry = m?.[1] === "education" ? result.output.resume.education[idx] : result.output.resume.experience[idx];
    const type = m?.[3] === "school" ? "school" : "company";
    const written = guessWritten(entry?.source ?? "", type);
    setRows((prev) => (prev.length >= MAX_ROWS ? prev : [...prev, { type, written, showAs: f.value }]));
    decide(f.id, "kept");
  }

  function pickExample(c: SampleCase) {
    setExamplesOpen(false);
    if (original.trim() !== "" || jd.trim() !== "") {
      setAskSample({ c, deep: false });
      return;
    }
    set({ original: c.original, jd: c.jd, mode: c.mode, lang: c.lang });
  }

  function jump(s: Step) {
    stopMatch();
    setPhase("input");
    go(s);
  }

  const refit = (res: ResultState, dec: Record<string, Decision>, pb: string[], tplId: TemplateId): Fit =>
    computeFit(res.output, res.findings, dec, pb, res.original, t("flow.addedHeading"), tplId, res.lang);

  function decide(id: string, d: Decision | null) {
    if (!result) return;
    const rest = Object.fromEntries(Object.entries(decisions).filter(([k]) => k !== id));
    const next = d === null ? rest : { ...rest, [id]: d };
    setDecisions(next);
    setFit(refit(result, next, putBack, tpl));
  }

  function putBackLine(source: string) {
    if (!result) return;
    const next = putBack.includes(source) ? putBack : [...putBack, source];
    setPutBack(next);
    setFit(refit(result, decisions, next, tpl));
  }

  function changeTemplate(id: TemplateId) {
    set({ tpl: id });
    if (result) setFit(refit(result, decisions, putBack, id));
  }

  const shown = fit?.shown ?? null;

  const autosaveNote = (extra?: ReactNode) => (
    <p className="fsmall fcenter" data-testid="autosave-note">
      {t("wz.autosave.note")}{" "}
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAskClear(true)}>
        {t("wz.clearAll")}
      </button>
      {extra}
      {notSaved ? (
        <span className="fsmall" role="status" data-testid="key-not-saved">
          {" "}
          {t("wz.keyGuard.notSaved")}
        </span>
      ) : null}
      {keyCleared ? (
        <span className="fsmall" role="status" data-testid="key-cleared">
          {" "}
          {t("wz.keyGuard.cleared")}
        </span>
      ) : null}
      {otherTab ? (
        <span className="fsmall" role="status" data-testid="key-other-tab">
          {" "}
          {t("wz.keyGuard.otherTab")}
        </span>
      ) : null}
    </p>
  );
  const sampleDialog = askSample ? (
    <Dialog
      title={t("flow.sample.title")}
      cancel={{ label: t("flow.sample.keep") }}
      main={{ label: t("flow.sample.use") }}
      returnFocus={askSample.deep ? undefined : () => exTrigger.current}
      onCancel={() => setAskSample(null)}
      onConfirm={() => {
        const { c, deep } = askSample;
        setAskSample(null);
        if (deep) {
          dispatch({ type: "set", patch: { original: c.original, jd: c.jd, mode: c.mode, lang: c.lang } });
          dispatch({ type: "go", step: 1 });
        } else {
          set({ original: c.original, jd: c.jd, mode: c.mode, lang: c.lang });
        }
      }}
    >
      {t("flow.sample.body")}
    </Dialog>
  ) : null;
  const clearDialog = askClear ? (
    <Dialog
      destructive
      title={t("wz.clear.title")}
      cancel={{ label: t("dlg.cancel") }}
      main={{ label: t("wz.clear.yes") }}
      onCancel={() => setAskClear(false)}
      onConfirm={() => {
        setAskClear(false);
        clearEverything();
      }}
    >
      {t(isRemembered() ? "wz.clear.bodyKey" : "wz.clear.body")}
    </Dialog>
  ) : null;
  const keyDialog = askKey ? (
    <KeyDialog
      onKeep={() => setAskKey(false)}
      onDelete={() => {
        cfg.forgetKey();
        setAskKey(false);
      }}
    />
  ) : null;

  if (phase === "editing" && editing) {
    return (
      <div className="fedit">
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => setPhase("result")}>
          {t("flow.back")}
        </button>
        <ResumeEditor
          initial={editing}
          openItems={result ? unresolvedCount(result.findings, decisions) : 0}
          note={
            <>
              {autosaveNote()}
              <p className="field-hint">{t("ed.notSaved")}</p>
            </>
          }
        />
        {keyDialog}
      {clearDialog}
      {sampleDialog}
      </div>
    );
  }

  const hint = (key: string, text: string) => (
    <p key={key} data-hint={key} className="fsmall">
      {text}
    </p>
  );
  const textStep = (kind: "resume" | "jd") => {
    const isResume = kind === "resume";
    const text = isResume ? original : jd;
    const problem = isResume ? resumeProblem : jdProblem;
    const max = isResume ? RESUME_MAX_CHARS : JD_MAX_CHARS;
    return {
      body: (
        <>
          {isResume ? (
            <div className="wz-example">
              <button type="button" ref={exTrigger} className="btn btn-sm btn-secondary" aria-expanded={examplesOpen} onClick={() => setExamplesOpen((o) => !o)}>
                {t("flow.example")}
              </button>
              {examplesOpen ? (
                <div className="wz-example-list" role="group" aria-label={t("flow.example")}>
                  {SAMPLE_CASES.map((c) => (
                    <button key={c.id} type="button" className="btn btn-sm btn-ghost" onClick={() => pickExample(c)}>
                      {c.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="wz-sr" htmlFor={`${uid}-${kind}`}>
            {t(isResume ? "flow.resumeLabel" : "flow.jdLabel")}
          </label>
          <textarea
            id={`${uid}-${kind}`}
            className="input input-area ftext"
            rows={isResume ? 14 : 12}
            value={text}
            onChange={(e) => set(isResume ? { original: e.target.value } : { jd: e.target.value })}
          />
          <div className="wz-meta">
            <Counter id={isResume ? "resume-counter" : "jd-counter"} n={text.length} max={max} over={problem === "over"} />
            {isResume ? <a href="#/faq">{t("wz.faqLink")}</a> : null}
          </div>
        </>
      ),
      ok: problem === null,
      hint: problem === "empty" ? [hint(kind, t(isResume ? "flow.hint.resume" : "flow.hint.jd"))] : problem === "over" ? [hint(kind, t(isResume ? "wz.over.resume" : "wz.over.jd"))] : [],
    };
  };

  let body: ReactNode = null;
  let ok = true;
  let hints: ReactNode[] = [];
  if (step === 1 || step === 2) {
    const s = textStep(step === 1 ? "resume" : "jd");
    body = s.body;
    ok = s.ok;
    hints = s.hint;
  } else if (step === 3) {
    body = (
      <>
        <h3 className="wz-label" id={`${uid}-tpl`}>{t("wz.lbl.template")}</h3>
        <div
          className="ftpls"
          role="radiogroup"
          aria-labelledby={`${uid}-tpl`}
          onKeyDown={(e) => arrowKeys(e, TEMPLATES.length, TEMPLATES.findIndex((x) => x.id === tpl), (i) => set({ tpl: TEMPLATES[i]?.id ?? DEFAULT_TEMPLATE }))}
        >
          {TEMPLATES.map((x) => (
            <div key={x.id} className="ftplw">
              <button
                type="button"
                role="radio"
                aria-checked={tpl === x.id}
                className={`ftpl${tpl === x.id ? " sel" : ""}`}
                onClick={() => set({ tpl: x.id })}
              >
                <Thumb id={x.id} />
                <span className="flb">
                  {t(TPL_KEY[x.id])}
                  {x.id === DEFAULT_TEMPLATE ? <span className="ftag"> {t("flow.tpl.default")}</span> : null}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={(e) => setTplPrev({ id: x.id, opener: e.currentTarget })}
              >
                {t("wz.prev.btn")}
              </button>
            </div>
          ))}
        </div>
        {tplPrev ? (
          <PreviewDialog
            initial={tplPrev.id}
            lang={outLang}
            opener={tplPrev.opener}
            onUse={(id) => {
              set({ tpl: id });
              setTplPrev(null);
            }}
            onClose={() => setTplPrev(null)}
          />
        ) : null}
        <h3 className="wz-label" id={`${uid}-lang`}>{t("tpl.langLabel")}</h3>
        <div
          className="fseg"
          role="radiogroup"
          aria-labelledby={`${uid}-lang`}
          onKeyDown={(e) => arrowKeys(e, 2, outLang === "zh" ? 0 : 1, (i) => set({ lang: i === 0 ? "zh" : "en" }))}
        >
          {(["zh", "en"] as const).map((l) => (
            <button key={l} type="button" role="radio" aria-checked={outLang === l} className={outLang === l ? "on" : ""} onClick={() => set({ lang: l })}>
              {l === "zh" ? t("tpl.chinese") : t("tpl.english")}
            </button>
          ))}
        </div>
        <h3 className="wz-label" id={`${uid}-mode`}>{t("wz.lbl.mode")}</h3>
        <div
          className="wz-modes"
          role="radiogroup"
          aria-labelledby={`${uid}-mode`}
          onKeyDown={(e) => arrowKeys(e, MODES.length, MODES.indexOf(mode), (i) => set({ mode: MODES[i] ?? "balanced" }))}
        >
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              data-mode={m}
              aria-checked={mode === m}
              aria-labelledby={`${uid}-${m}-t`}
              aria-describedby={`${uid}-${m}-d`}
              className={`wz-mode${mode === m ? " sel" : ""}`}
              onClick={() => set({ mode: m })}
            >
              <span className="wz-mode-t" id={`${uid}-${m}-t`}>
                <span className="wz-radio" aria-hidden="true" />
                {t(MODE_KEY[m])}
              </span>
              <span className="wz-mode-d" id={`${uid}-${m}-d`}>
                {t(MODE_DESC[m])}
              </span>
            </button>
          ))}
        </div>
      </>
    );
  } else if (step === 4) {
    ok = ready;
    hints = keyMissing && !sample ? [hint("key", t("flow.hint.key"))] : keyHealth.state === "bad" && keyHealth.kind && !sample ? [hint("key-bad", t(`ai.msg.${keyHealth.kind}` as StrKey))] : [];
    const firstLine = jd.split("\n").find((l) => l.trim() !== "") ?? "";
    const row = (k: string, label: string, value: ReactNode, to: Step) => (
      <div className="wz-row" data-row={k}>
        <span>{label}</span>
        <b className="wz-val">{value}</b>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => go(to)}>
          {t("wz.edit")}
        </button>
      </div>
    );
    body = (
      <>
        <div className="wz-sum" data-testid="step4-summary">
          {row("resume", t("wz.sum.resume"), t("wz.sum.len").replace("{n}", fmt(original.length)), 1)}
          {row("jd", t("wz.sum.jd"), <><span className="wz-clip">{firstLine}</span> <span className="wz-len">({t("wz.sum.len").replace("{n}", fmt(jd.length))})</span></>, 2)}
          {row("options", t("wz.sum.options"), `${t(TPL_KEY[tpl])} · ${outLang === "zh" ? t("tpl.chinese") : t("tpl.english")} · ${t(MODE_KEY[mode])}`, 3)}
          {active.length > 0 ? <NameMaskSummary masked={masked} onEdit={() => setMaskOpen(true)} /> : null}
        </div>
        <NameMaskPanel rows={rows} onChange={setRows} open={maskOpen} onOpen={setMaskOpen} masked={masked} onSee={() => setPreview(true)} />
        {maskBlocked ? (
          <p className="field-error" role="alert" data-testid="mask-input-error">
            {t("mask.err.input")}
          </p>
        ) : null}
        {preview && masked ? <MaskPreview masked={masked} onClose={() => setPreview(false)} /> : null}
        <KeyArea cfg={cfg} onDeleteAll={() => clearEverything(true)} />
        {interrupted ? (
          <p className="fnote" role="status" data-testid="interrupted">
            {t("wz.interrupted")}
          </p>
        ) : null}
        {block ? (
          <p className="field-error" role="alert" data-testid="mask-block">
            {block}
          </p>
        ) : null}
        {error ? (
          <p className="field-error" role="alert">
            {t(error)}
          </p>
        ) : null}
        {error && details ? (
          <details>
            <summary>{t("flow.details")}</summary>
            {details.cause !== "" ? <p className="fsmall">{t("flow.details.cause").replace("{cause}", details.cause)}</p> : null}
            {details.tokens !== null ? <p className="fsmall">{t("flow.details.tokens").replace("{n}", fmt(details.tokens))}</p> : null}
          </details>
        ) : null}
      </>
    );
  }

  const stepper = <Stepper step={step} locked={running} onGo={jump} />;

  if (step === 5 && running) {
    return (
      <div ref={root} className="wz">
        {stepper}
        <Progress onCancel={() => setAsking(true)} chars={chars} />
        {asking ? <CancelDialog title={t("flow.cancelTitle")} onKeep={() => setAsking(false)} onConfirm={confirmCancel} /> : null}
      </div>
    );
  }

  if (step === 5 && result && shown) {
    return (
      <div ref={root} className="wz wz-result">
        {stepper}
        <h2 className="wz-sr" data-testid="step-heading" tabIndex={-1}>
          {t("wz.sr.result")}
        </h2>
        <ResultView
            output={result.output}
            shown={shown}
            findings={result.findings}
            decisions={decisions}
            onDecide={decide}
            crossLang={detectLang(result.original) !== result.lang}
            snapshot={result.snapshot}
            example={result.base.model === EXAMPLE_MODEL}
            tpl={tpl}
            onTemplate={changeTemplate}
            over={fit?.over ?? false}
            onPutBack={putBackLine}
            onAddName={addNameRow}
            match={{ match: result.match ?? prepared, example: !result.match && prepared !== null, running: matchRunning, note: matchBlock, error: !keyMissing && matchError === "match.err.noKey" ? null : matchError, onGenerate: () => void generateMatch(), onCancel: () => setMatchAsking(true) }}
            onEditInput={() => jump(1)}
            onEditResult={(r) => {
              setEditing(r);
              setPhase("editing");
            }}
        />
        {matchAsking && matchRunning ? <CancelDialog title={t("match.cancelTitle")} onKeep={() => setMatchAsking(false)} onConfirm={stopMatch} /> : null}
        {autosaveNote(
          <>
            {" "}
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setAskDelete(true)}>
              {t("ai.deleteAll")}
            </button>
          </>,
        )}
        {askDelete ? (
          <DeleteDialog
            onCancel={() => setAskDelete(false)}
            onConfirm={() => {
              setAskDelete(false);
              clearEverything(true);
            }}
          />
        ) : null}
        {keyDialog}
        {clearDialog}
        {sampleDialog}
      </div>
    );
  }

  const stepNo = step === 5 ? 4 : step;
  const nextLabel = stepNo === 4 ? t("flow.generate") : t(STEP_NEXT[stepNo] ?? "wz.next.2");
  return (
    <div ref={root} className="wz">
      {stepper}
      <section className="card fcard wz-card">
        <h2 className="wz-h" data-testid="step-heading" tabIndex={-1}>
          {t(`wz.h.${stepNo}` as StrKey)}
        </h2>
        <p className="wz-lead">{t(`wz.lead.${stepNo}` as StrKey)}</p>
        {body}
        <Footer
          step={stepNo as Step}
          nextLabel={nextLabel}
          ok={ok}
          hint={hints}
          onBack={() => go(Math.max(1, stepNo - 1) as Step)}
          onNext={() => (stepNo === 4 ? void generate() : go((stepNo + 1) as Step))}
        />
        {stepNo === 4 ? (
          <>
            <p className="fsmall fcenter">{t("flow.time")}</p>
            <AiConsentLine />
            {result ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => jump(5)}>
                {t("flow.back")}
              </button>
            ) : null}
          </>
        ) : null}
      </section>
      {autosaveNote()}
      {keyDialog}
        {clearDialog}
        {sampleDialog}
    </div>
  );
}
