import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { factCheck } from "../ai/factCheck.ts";
import type { TailorMode } from "../ai/tailor.ts";
import { toResume } from "../features/tailor/apply.ts";
import { TemplateView } from "../features/templates/TemplateView.tsx";
import { SAMPLE_CASES } from "../examples/index.ts";
import type { SampleCase } from "../examples/index.ts";
import { useT } from "../i18n/index.ts";
import type { StrKey } from "../i18n/en.ts";
import { PAGE_W } from "../layout/pageFit.ts";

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

const WIDE = "(min-width: 761px)";
const isWide = (): boolean => typeof window.matchMedia !== "function" || window.matchMedia(WIDE).matches;

function ExampleCase({ c, index }: { c: SampleCase; index: number }) {
  const t = useT();
  const [origOpen, setOrigOpen] = useState(isWide);
  const [scale, setScale] = useState(1);
  const [pages, setPages] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const resume = useMemo(() => toResume(c.output), [c]);
  const findings = useMemo(() => factCheck(c.original, c.output, { outputLang: c.lang }), [c]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const count = () => setPages(Math.max(1, el.querySelectorAll("[data-page]").length));
    count();
    const mo = new MutationObserver(count);
    mo.observe(el, { childList: true, subtree: true });
    const fit = () => {
      if (el.clientWidth > 0) setScale(Math.min(1, el.clientWidth / PAGE_W));
    };
    fit();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    ro?.observe(el);
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, [c]);

  const chipMode = t("ex.chip.mode").replace("{m}", t(MODE_KEY[c.mode]));
  const chipLang = t("ex.chip.lang").replace("{l}", c.lang === "en" ? t("tpl.english") : t("tpl.chinese"));
  const line =
    findings.length === 0 ? t("ex.clean") : `${t("ex.found")} ${findings.map((f) => `${f.where}: ${f.value}`).join("; ")}`;

  return (
    <div className="ex-case">
      <div className="card ex-block">
        <h3>{t("ex.jd")}</h3>
        <div className="ex-text">
          <Highlighted text={c.jd} phrases={c.keyPhrases} />
        </div>
      </div>

      <details
        className="card ex-block ex-orig"
        open={origOpen}
        onToggle={(e) => setOrigOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{t("ex.original")}</summary>
        <div className="ex-text" data-testid="example-original">
          {c.original}
        </div>
      </details>

      <div className="ex-chips" data-testid="example-chips">
        <span className="ex-chip">{chipMode}</span>
        <span className="ex-chip">{chipLang}</span>
      </div>

      <div className="card ex-block">
        <div className="ex-tailored-head">
          <h3>{t("ex.tailored")}</h3>
          <span className="ex-pages" data-testid="example-pagecount">
            {t("flow.pages").replace("{n}", String(pages))}
          </span>
        </div>
        <div className="ex-stage" ref={stage}>
          <div className="ex-page" style={{ zoom: scale }}>
            <TemplateView id="classic" resume={resume} lang={c.lang} />
          </div>
        </div>
      </div>

      <div className="card ex-block">
        <h3>{t("ex.changed")}</h3>
        <ul>
          {c.output.changes.map((x, i) => (
            <li key={i}>
              <b>{x.where}</b>: {x.what}
            </li>
          ))}
        </ul>
      </div>

      <div className="card ex-block">
        <h3>{t("ex.notIn")}</h3>
        <ul>
          {c.output.notIncluded.map((x, i) => (
            <li key={i}>{x.source}</li>
          ))}
        </ul>
      </div>

      <p className={findings.length === 0 ? "ex-check good" : "ex-check bad"} data-testid="example-factcheck">
        {line}
      </p>

      <div className="ctas ex-ctas">
        <a className="btn btn-primary" href={`#/app?sample=${index + 1}`}>
          {t("ex.try")}
        </a>
        <a className="btn btn-ghost" href="#/app">
          {t("ex.start")}
        </a>
      </div>
    </div>
  );
}

export function ExamplePage() {
  const t = useT();
  const [active, setActive] = useState(0);
  const c = SAMPLE_CASES[active] ?? SAMPLE_CASES[0];
  return (
    <>
      <section className="alt page-head">
        <div className="wrap">
          <h1 className="sr-only">{t("nav.example")}</h1>
          <h2 className="h2">{t("ex.h2")}</h2>
          <p className="lead">{t("ex.lead")}</p>
        </div>
      </section>
      <section className="page-body">
        <div className="wrap stack wide">
          <div className="tpl-switch ex-switch" role="radiogroup" aria-label={t("ex.switch")}>
            {SAMPLE_CASES.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={i === active}
                className={i === active ? "btn btn-sm btn-primary" : "btn btn-sm btn-ghost"}
                onClick={() => setActive(i)}
              >
                {s.label}
              </button>
            ))}
          </div>
          {c ? <ExampleCase key={c.id} c={c} index={active} /> : null}
          <p className="ex-honesty">{t("ex.honesty")}</p>
        </div>
      </section>
    </>
  );
}
