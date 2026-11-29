// The "Match analysis" tab: a button before a run, a plain-text analysis after. Every model string is rendered as a React text node.
import type { MatchOutput, MatchStatus } from "../../ai/types.ts";
import type { StrKey } from "../../i18n/en.ts";
import { useT } from "../../i18n/index.ts";

export interface MatchState {
  output: MatchOutput;
  dropped: number;
}

export interface MatchPanelProps {
  match: MatchState | null;
  running: boolean;
  error: StrKey | null;
  /** Why nothing was sent because of the name table. */
  note?: string | null;
  /** The analysis shown is the prepared one of an example (no AI call). */
  example?: boolean;
  onGenerate: () => void;
  onCancel: () => void;
}

const STATUSES: MatchStatus[] = ["evidence", "partial", "missing"];
const COUNT_KEY: Record<MatchStatus, StrKey> = { evidence: "match.count.evidence", partial: "match.count.partial", missing: "match.count.missing" };
const STATUS_KEY: Record<MatchStatus, StrKey> = { evidence: "match.status.evidence", partial: "match.status.partial", missing: "match.status.missing" };

type IconName = "check" | "half" | "cross" | "warn";
const STATUS_ICON: Record<MatchStatus, IconName> = { evidence: "check", partial: "half", missing: "cross" };

/** A drawn icon (SVG, no text character); hidden from screen readers, the text beside it is read. */
function Icon({ name }: { name: IconName }) {
  return (
    <span className="fmicon" aria-hidden="true" data-icon={name}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {name === "check" ? <path d="M3 8.5l3.2 3.2L13 4.8" /> : null}
        {name === "half" ? (
          <>
            <circle cx="8" cy="8" r="6" />
            <path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" />
          </>
        ) : null}
        {name === "cross" ? <path d="M4 4l8 8M12 4l-8 8" /> : null}
        {name === "warn" ? <path d="M8 2.2l6 11H2zM8 6.5v3.2M8 11.6v.1" /> : null}
      </svg>
    </span>
  );
}

export function MatchPanel(p: MatchPanelProps) {
  const t = useT();
  if (p.match === null) {
    return (
      <>
        {p.running ? (
          <>
            <p className="fsmall" role="status">{t("match.running")}</p>
            <div className="frow">
              <button type="button" className="btn btn-sm btn-secondary" onClick={p.onCancel}>
                {t("flow.cancel")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="fsmall">{t("match.lead")}</p>
            <div className="frow">
              <button type="button" className="btn btn-sm btn-primary" onClick={p.onGenerate}>
                {t("match.generate")}
              </button>
            </div>
          </>
        )}
        {p.note ? (
          <p className="field-error" role="alert">
            {p.note}
          </p>
        ) : null}
        {p.error ? (
          <p className="field-error" role="alert">
            {t(p.error)}
          </p>
        ) : null}
      </>
    );
  }
  const { output: o, dropped } = p.match;
  return (
    <div className="fmatch" data-testid="match-result">
      {p.example ? <p className="fnote" role="status">{t("flow.example.result")}</p> : null}
      <div className="fmatch-counts">
        {STATUSES.map((s) => (
          <span key={s} className={`fcnt match-${s}`} data-testid={`match-count-${s}`}>
            {t(COUNT_KEY[s])} {o.requirements.filter((r) => r.status === s).length}
          </span>
        ))}
      </div>
      {dropped > 0 ? <p className="fsmall" role="status">{t("match.removed").replace("{n}", String(dropped))}</p> : null}
      {o.requirements.length > 0 ? (
        <section className="fgroup">
          <h3 className="fsub">{t("match.h.requirements")}</h3>
          <ul className="flist">
            {o.requirements.map((r, i) => (
              <li key={i} className={`fmreq match-${r.status}`} data-testid="match-req" data-status={r.status}>
                <div className="fmstat" data-testid="match-req-status">
                  <Icon name={STATUS_ICON[r.status]} />
                  <span>{t(STATUS_KEY[r.status])}</span>
                </div>
                <div data-testid="match-req-quote">{r.jdQuote}</div>
                <div className="fsmall fmev" data-testid="match-req-evidence">
                  {r.evidenceQuote ? (
                    <>
                      {t("match.from")} <mark>{r.evidenceQuote}</mark>
                    </>
                  ) : (
                    t("match.notFound")
                  )}
                </div>
                <div className="fsmall" data-testid="match-req-note">{r.note}</div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {o.strengths.length > 0 ? (
        <section className="fgroup">
          <h3 className="fsub">{t("match.h.strengths")}</h3>
          {o.strengths.map((s, i) => (
            <div key={i} className="ffind match-evidence" data-testid="match-strength">
              <div className="fmhead">
                <Icon name="check" />
                <div className="fq">{s.jdQuote}</div>
              </div>
              <div className="fsmall">{s.note}</div>
              <div className="fsmall">
                <b>{t("match.how")}</b>: {s.howToTell}
              </div>
            </div>
          ))}
        </section>
      ) : null}
      {o.gaps.length > 0 ? (
        <section className="fgroup">
          <h3 className="fsub">{t("match.h.gaps")}</h3>
          {o.gaps.map((g, i) => (
            <div key={i} className="ffind amber match-partial" data-testid="match-gap">
              <div className="fmhead">
                <Icon name="warn" />
                <div className="fq">{g.jdQuote}</div>
              </div>
              <div className="fsmall">{g.howToAddress}</div>
            </div>
          ))}
        </section>
      ) : null}
      <section className="fgroup">
        <h3 className="fsub">{t("match.h.questions")}</h3>
        {o.interviewQuestions.map((q, i) => (
          <div key={i} className="ffind" data-testid="match-question">
            <div className="fq">{q.question}</div>
            <div className="fsmall"><b>{t("match.star")}</b></div>
            <ul className="flist">
              {q.starPoints.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="fgroup">
        <h3 className="fsub">{t("match.h.ask")}</h3>
        <ul className="flist">
          {o.questionsToAsk.map((q, i) => (
            <li key={i} data-testid="match-ask">{q}</li>
          ))}
        </ul>
      </section>
      <p className="fsmall">{t("match.footer")}</p>
    </div>
  );
}
