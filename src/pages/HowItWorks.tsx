import type { StrKey } from "../i18n/en.ts";
import { useT } from "../i18n/index.ts";

const STEPS = [1, 2, 3, 4, 5];
const ROLES = ["ai", "code", "you"];
const ROWS = [1, 2, 3, 4, 5, 6];

export function HowItWorks() {
  const t = useT();
  const k = (s: string) => t(s as StrKey);
  return (
    <>
      <section className="how-head">
        <div className="wrap">
          <h1>{t("how.h1")}</h1>
          <p className="sub">{t("how.sub")}</p>
        </div>
      </section>
      <section>
        <div className="wrap">
          <ol className="how-steps" aria-label={t("how.stepsLabel")}>
            {STEPS.map((n) => (
              <li key={n}>
                <span className="num" aria-hidden="true">
                  {n}
                </span>
                <div>
                  <h3>
                    {k(`how.s${n}.t`)}
                    {n === 4 ? <span className="how-tag">{t("how.s4.tag")}</span> : null}
                  </h3>
                  <p>{k(`how.s${n}.l`)}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="how-hint">
            <span>{t("how.noKey")}</span>
            <a href="#/example">{t("how.noKeyLink")}</a>
          </div>
        </div>
      </section>
      <section className="how-block alt">
        <div className="wrap">
          <h2>{t("how.flow.h2")}</h2>
          <div className="how-flow" role="group" aria-label={t("how.flow.h2")}>
            <div className="node">
              <strong>{t("how.flow.you")}</strong>
              <span>{t("how.flow.youSub")}</span>
            </div>
            <span className="link-sign" aria-hidden="true">
              ⇄
            </span>
            <div className="node">
              <strong>{t("how.flow.ai")}</strong>
              <span>{t("how.flow.aiSub")}</span>
            </div>
          </div>
          <p className="how-none">{t("how.flow.none")}</p>
          <div className="how-facts">
            {[1, 2, 3].map((n) => (
              <div className="how-fact" key={n}>
                <strong>{k(`how.fact.${n}.t`)}</strong>
                <p>{k(`how.fact.${n}.l`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="how-block">
        <div className="wrap">
          <h2>{t("how.roles.h2")}</h2>
          <div className="how-roles">
            {ROLES.map((r) => (
              <div className="how-role" key={r}>
                <span className="small">{k(`how.role.${r}.tag`)}</span>
                <h3>{k(`how.role.${r}.t`)}</h3>
                <p>{k(`how.role.${r}.l`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="how-block alt">
        <div className="wrap">
          <h2>{t("how.cmp.h2")}</h2>
          <p className="how-cmp-lead">{t("how.cmp.lead")}</p>
          <table className="how-cmp">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{t("how.cmp.colItem")}</span>
                </th>
                <th scope="col">{t("how.cmp.colThem")}</th>
                <th scope="col">{t("how.cmp.colUs")}</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((n) => (
                <tr key={n}>
                  <th scope="row">{k(`how.cmp.${n}.t`)}</th>
                  <td data-label={t("how.cmp.themLabel")}>{k(`how.cmp.${n}.a`)}</td>
                  <td className="us" data-label={t("how.cmp.usLabel")}>
                    <span className="tick" aria-hidden="true">
                      ✓
                    </span>
                    {k(`how.cmp.${n}.b`)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="how-foot">{t("how.cmp.foot")}</p>
        </div>
      </section>
      <section className="how-close">
        <div className="wrap">
          <h2>{t("how.close")}</h2>
          <div className="row">
            <a className="btn btn-primary btn-lg" href="#/app">
              {t("how.start")}
            </a>
            <a className="link" href="#/example">
              {t("how.noKeyLink")}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
