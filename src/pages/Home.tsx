import { Fragment, useSyncExternalStore } from "react";
import { RichText } from "../app/RichText.tsx";
import { useRich, useT } from "../i18n/index.ts";
import { CheckIcon, FreeIcon, LockIcon } from "../icons/index.tsx";
import type { StrKey } from "../i18n/en.ts";

const REASON_ICONS = [FreeIcon, LockIcon, CheckIcon];
const N = [1, 2, 3] as const;
const PHONE_QUERY = "(max-width: 639px)";

/** Splits a line after each clause mark (，。 and ", " or ". " in English); the marks stay with their clause. */
function clauses(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    const next = text[i + 1];
    const end = c === "，" || c === "。" || ((c === "," || c === ".") && next === " ");
    if (end && i + 1 < text.length) {
      out.push(text.slice(from, i + 1));
      from = i + 1;
    }
  }
  out.push(text.slice(from));
  return out.map((x) => x.trim()).filter((x) => x.length > 0);
}

/** One no-wrap span per clause, so a line breaks only after a clause mark. */
function Clauses({ text }: { text: string }) {
  const parts = clauses(text);
  return (
    <>
      {parts.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && /[,.]$/.test(parts[i - 1] ?? "") ? " " : null}
          <span className="hm-nb">{c}</span>
        </Fragment>
      ))}
    </>
  );
}

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const snapshot = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches;

export function Home() {
  const t = useT();
  const rich = useRich();
  const phone = useSyncExternalStore(subscribe, snapshot, () => false);
  const k = (s: string) => t(s as StrKey);
  return (
    <>
      <section className="hm-hero" data-testid="home-hero">
        <div className="hm-wrap">
          <h1 className="hm-h1">
            <Clauses text={t("home.h1")} />
          </h1>
          <p className="sub hm-sub">
            <Clauses text={t("home.sub")} />
          </p>
          <div className="hm-ctas">
            <a className="btn btn-primary hm-btn" href="#/app">
              {t("nav.start")}
            </a>
            <a className="hm-link" href="#/example">
              {t("home.example")}
            </a>
          </div>
          <p className="hm-trust" data-testid="home-trust">
            {phone ? t("home.trustPhone") : t("home.trust")}
          </p>
        </div>
      </section>

      <section className="hm-band-grey">
        <div className="hm-shotwrap">
          <div className="hm-window" data-testid="home-shot">
            <div className="hm-wbar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>{t("home.jdTitle")}</span>
            </div>
            <div className="hm-split">
              <div className="hm-col hm-jd">
                <div className="hm-k">{t("home.jdTag")}</div>
                <div className="hm-t">{t("home.jdTitle")}</div>
                {rich["home.jd"].map((line, i) => (
                  <p key={i}>
                    <RichText parts={line} />
                  </p>
                ))}
              </div>
              <div className="hm-col hm-cv">
                <div className="hm-k">{t("home.cvTag")}</div>
                <div className="hm-t">{t("home.cvTitle")}</div>
                {rich["home.cv"].map((line, i) => (
                  <div className="hm-ln" key={i}>
                    <span className="hm-tick" aria-hidden="true">
                      ✓
                    </span>
                    <div>
                      <span className="hm-line">
                        <RichText parts={line} />
                      </span>
                      <span className="hm-src">{k(`home.src.${i + 1}`)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="hm-cap">
            <span>{t("home.note")}</span>
            <a className="hm-link hm-link-sm" href="#/how-it-works">
              {t("home.how")}
            </a>
          </div>
        </div>
      </section>

      <section className="hm-sec">
        <div className="hm-wrap">
          <h2 className="hm-h2">{t("home.reasons.title")}</h2>
          <p className="hm-lead">{t("home.reasons.lead")}</p>
          <div className="hm-tiles">
            {N.map((n, i) => {
              const Icon = REASON_ICONS[i] ?? FreeIcon;
              return (
                <div className="hm-tile" data-testid={`home-reason-${n}`} key={n}>
                  <div className="hm-ic">
                    <Icon />
                  </div>
                  <h3>{k(`home.reason.${n}.title`)}</h3>
                  <p>{k(`home.reason.${n}.body`)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="hm-sec hm-sec-grey">
        <div className="hm-wrap">
          <h2 className="hm-h2">{t("home.steps.title")}</h2>
          <p className="hm-lead">{t("home.steps.lead")}</p>
          <div className="hm-tiles">
            {N.map((n) => (
              <div className="hm-tile" data-testid={`home-step-${n}`} key={n}>
                <div className="hm-num">{`0${n}`}</div>
                <h3>{k(`home.step.${n}.title`)}</h3>
                <p>{k(`home.step.${n}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hm-closing">
        <div className="hm-wrap">
          <h2>{t("home.band")}</h2>
          <a className="btn btn-primary hm-btn" href="#/app">
            {t("nav.start")}
          </a>
        </div>
      </section>
    </>
  );
}
