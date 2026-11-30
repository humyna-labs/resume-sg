import { useState } from "react";
import { useKeyHealth } from "../../ai/keyHealth.ts";
import { CUSTOM_CHOICE, MODEL_CHOICES } from "../../ai/settings.ts";
import { useT } from "../../i18n/index.ts";
import type { StrKey } from "../../i18n/en.ts";
import { AiSettings, DeleteDialog, testConnection } from "../ai-settings/AiSettings.tsx";
import type { AiConfig } from "../ai-settings/useAiConfig.ts";

const mask = (key: string): string => `${key.startsWith("sk-ant-") ? "sk-ant-" : ""}••••••••${key.slice(-4)}`;

/**
 * Part of step 4, inside its card. With a key that is not remembered on this device: a compact row (masked key,
 * state, Change) and the model. Without a key, or with a remembered one: the full AI settings panel with the 3-step help.
 */
export function KeyArea({ cfg, onDeleteAll }: { cfg: AiConfig; onDeleteAll?: () => void }) {
  const t = useT();
  const [compact, setCompact] = useState(() => cfg.key !== "" && !cfg.remember);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<StrKey | null>(null);
  const health = useKeyHealth();
  // The compact row says the key works only after a call succeeded: a key of the wrong format, or one the API refused,
  // gets the full panel. A key that was cleared (for example in another tab) too: a new key can be typed there.
  if (compact && (cfg.key === "" || !cfg.key.startsWith("sk-ant-") || health.state === "bad")) setCompact(false);

  async function onTest() {
    if (busy || !cfg.modelOk) return;
    setBusy(true);
    setResult(null);
    try {
      setResult(await testConnection(cfg.key, cfg.model));
    } finally {
      setBusy(false);
    }
  }
  if (!compact) {
    return (
      <div data-testid="key-row">
        <AiSettings cfg={cfg} bare onDeleteAll={onDeleteAll} />
      </div>
    );
  }
  return (
    <div className="fkey" data-testid="key-row">
      <h3 className="wz-label">{t("flow.key.row")}</h3>
      <div className="fkeybox">
        <span>
          <b>{mask(cfg.key)}</b> {health.state === "ok" ? (
            <span className="fok">✓ {t("flow.key.ok")}</span>
          ) : (
            <span className="fwait">● {t("flow.key.untested")}</span>
          )}
        </span>
        <span className="field-row">
          {health.state === "ok" ? null : (
            <button type="button" className="btn btn-sm btn-secondary" disabled={busy || !cfg.modelOk} onClick={() => void onTest()}>
              {t("ai.test")}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCompact(false)}>
            {t("flow.key.change")}
          </button>
        </span>
      </div>
      {result && result !== "ai.msg.ok" ? (
        <p className="test-result" role="status">
          {t(result)}
        </p>
      ) : null}
      <div className="field">
        <label htmlFor="fkey-model">{t("ai.modelSelect")}</label>
        <select
          id="fkey-model"
          className="input"
          value={cfg.choice}
          onChange={(e) => {
            cfg.setChoice(e.target.value);
            if (e.target.value === CUSTOM_CHOICE) setCompact(false);
          }}
        >
          {MODEL_CHOICES.map((m) => (
            <option key={m.value} value={m.value}>
              {t(m.labelKey)}
            </option>
          ))}
          <option value={CUSTOM_CHOICE}>{t("ai.model.other")}</option>
        </select>
      </div>
      <p className="fsmall">{t("flow.key.note")}</p>
      <div className="test-row">
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => setConfirming(true)}>
          {t("ai.deleteAll")}
        </button>
      </div>
      {confirming ? (
        <DeleteDialog
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            if (onDeleteAll) onDeleteAll();
            else cfg.forgetKey();
          }}
        />
      ) : null}
    </div>
  );
}
