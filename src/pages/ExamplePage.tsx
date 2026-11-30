import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { detectLang, factCheck } from "../ai/factCheck.ts";
import type { TailorMode } from "../ai/tailor.ts";
import { Segmented } from "../app/Segmented.tsx";
import { checkMatch } from "../ai/match.ts";
import { checkCounts } from "../examples/checkCounts.ts";
import { SAMPLE_CASES } from "../examples/index.ts";
import type { SampleCase } from "../examples/index.ts";
import { ResultView } from "../features/tailor/ResultView.tsx";
import { Stepper } from "../features/tailor/TailorFlow.tsx";
import type { Step } from "../features/tailor/wizardState.ts";
import { useT } from "../i18n/index.ts";
import type { StrKey } from "../i18n/en.ts";
import type { TemplateId } from "../templates/index.ts";

const MODE_KEY: Record<TailorMode, StrKey> = {
  balanced: "flow.mode.balanced",
  "results-first": "flow.mode.results",
  "career-change": "flow.mode.career",
};

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The job description with every key phrase in a mark (case-insensitive, longest phrase first). */
function Highlighted({ text, phrases }: { text: string; phrases: string[] }) {
  const parts = useMemo(() => {
    const list = [...phrases].sort((a, b) => b.length - a.length).map(escapeRe);
    if (list.length === 0) return [text];
    return text.split(new RegExp(`(${list.join("|")})`, "gi"));
  }, [text, phrases]);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

const PHONE = "(max-width: 640px)";
const isPhone = (): boolean => typeof window.matchMedia === "function" && window.matchMedia(PHONE).matches;

/** True at 640 px and below; follows the media change. Without matchMedia (tests, old browsers) the wide layout is used. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(PHONE);
    const on = () => setPhone(mql.matches);
    on();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", on);
      return () => mql.removeEventListener("change", on);
    }
    mql.addListener?.(on);
    return () => mql.removeListener?.(on);
  }, []);
  return phone;
}

const noop = (): void => undefined;

function ExampleStep({ c, step, tpl, onTemplate }: { c: SampleCase; step: Step; tpl: TemplateId; onTemplate: (id: TemplateId) => void }) {
  const t = useT();
  const findings = useMemo(() => factCheck(c.original, c.output, { outputLang: c.lang }), [c]);
  const counts = useMemo(() => checkCounts(c.original, c.output, { outputLang: c.lang }), [c]);
  const match = useMemo(() => {
    const { kept, dropped } = checkMatch(c.original, c.jd, c.match);
    return { output: kept, dropped };
  }, [c]);

  if (step === 1) {
    return (
      <section className="card ex-block" data-testid="example-step-panel" data-step="1">
        <h3>{t("ex.original")}</h3>
        <div className="ex-text" data-testid="example-original">
          {c.original}
        </div>
      </section>
    );
  }
  if (step === 2) {
    return (
      <section className="card ex-block" data-testid="example-step-panel" data-step="2">
        <h3>{t("ex.jd")}</h3>
        <div className="ex-text">
          <Highlighted text={c.jd} phrases={c.keyPhrases} />
        </div>
      </section>
    );
  }
  if (step === 3) {
    return (
      <section className="card ex-block" data-testid="example-step-panel" data-step="3">
        <h3>{t("wz.step.3")}</h3>
        <div className="ex-chips" data-testid="example-chips">
          <span className="ex-chip">{t("ex.chip.tpl").replace("{t}", t("flow.tpl.classic"))}</span>
          <span className="ex-chip">{t("ex.chip.lang").replace("{l}", c.lang === "en" ? t("tpl.english") : t("tpl.chinese"))}</span>
          <span className="ex-chip">{t("ex.chip.mode").replace("{m}", t(MODE_KEY[c.mode]))}</span>
        </div>
      </section>
    );
  }
  if (step === 4) {
    return (
      <section className="card ex-block" data-testid="example-step-panel" data-step="4">
        <h3>{t("wz.step.4")}</h3>
        <p className="ex-text">
          <span className="result-tag example-tag">{t("ex.step4")}</span>
        </p>
      </section>
    );
  }
  return (
    <div className="ex-result" data-testid="example-step-panel" data-step="5">
      <ResultView
        output={c.output}
        shown={c.output}
        findings={findings}
        decisions={{}}
        onDecide={noop}
        crossLang={detectLang(c.original) !== c.lang}
        snapshot={{ originalLen: c.original.length, jdLen: c.jd.length, lang: c.lang, mode: c.mode, modelName: "" }}
        tpl={tpl}
        onTemplate={onTemplate}
        onEditInput={noop}
        onEditResult={noop}
        over={false}
        onPutBack={noop}
        match={{ match, example: true, running: false, error: null, onGenerate: noop, onCancel: noop }}
        exampleView={{ counts }}
      />
    </div>
  );
}

export function ExamplePage() {
  const t = useT();
  const phone = usePhone();
  const [active, setActive] = useState(0);
  const [step, setStep] = useState<Step>(5);
  const [tpl, setTpl] = useState<TemplateId>("classic");
  // The bottom bar is a child of the page shell, so that it can stick to the screen's bottom edge past the footer.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const anchor = useCallback((el: HTMLElement | null) => {
    if (el) setHost(el.closest<HTMLElement>(".shell"));
  }, []);
  const c = SAMPLE_CASES[active] ?? SAMPLE_CASES[0];
  if (!c) return null;
  const caseKey = (i: number, short: boolean) => `ex.case.${i + 1}${short ? "s" : ""}` as StrKey;
  const pill = (
    <span className="expill" data-testid="example-pill">
      {t("ex.pill")}
    </span>
  );
  const switcher = (short: boolean) => (
    <Segmented
      kind="radiogroup"
      label={t("ex.switch")}
      full={short}
      value={String(active)}
      onChange={(id) => setActive(Number(id))}
      items={SAMPLE_CASES.map((_, i) => ({ id: String(i), label: t(caseKey(i, short)) }))}
    />
  );
  const tryHref = `#/app?sample=${c.id}`;
  return (
    <div className="example-page">
      <span hidden ref={anchor} />
      <div className="example-bar" data-testid="example-bar">
        {phone ? (
          <div className="example-bar-in">
            {pill}
            <span className="exnote">{t("ex.noAi")}</span>
          </div>
        ) : (
          <div className="example-bar-in">
            {pill}
            <span className="exnote">{t("ex.honesty")}</span>
            {switcher(false)}
            <a className="btn btn-secondary" href="#/app">
              {t("ex.start")}
            </a>
            <a className="btn btn-primary" href={tryHref}>
              {t("ex.try")}
            </a>
          </div>
        )}
      </div>
      <section className="page-body">
        <div className="wrap stack wide">
          <div className="ptitle">
            <h1>{t("ex.h2")}</h1>
            {phone ? null : <p>{t("ex.lead")}</p>}
          </div>
          {phone ? <div className="example-switch">{switcher(true)}</div> : null}
          <div className="wz wz-result">
            <Stepper
              step={step}
              locked={false}
              allDone
              onGo={setStep}
              lead={
                <span className="ex-step-pill" data-testid="example-stepper-pill">
                  {t("ex.stepPill")}
                </span>
              }
            />
            <ExampleStep key={`${c.id}-${step}`} c={c} step={step} tpl={tpl} onTemplate={setTpl} />
          </div>
        </div>
      </section>
      {phone && host
        ? createPortal(
            <div className="example-bottom-bar" data-testid="example-bottom-bar">
              <a className="btn btn-primary" href={tryHref}>
                {t("ex.try")}
              </a>
              <a className="btn btn-ghost" href="#/app">
                {t("ex.bottomStart")}
              </a>
            </div>,
            host,
          )
        : null}
    </div>
  );
}
