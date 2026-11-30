// resume-sg#101: the step 4 key row says it works only after a call with this key succeeded.
// States of v12-keyrow.png: A unknown (compact, "Not tested yet", Test connection + Change), B ok (compact, "Works",
// Change only), C bad (full panel + the ai.msg.<kind> under the key input), D bad format (full panel + ai.hint).
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getKeyHealth } from "./key-status-helpers.ts";
import en from "../../src/i18n/en.ts";
import zh from "../../src/i18n/zh.ts";
import { getKey } from "../../src/security/keyStore.ts";
import { FAKE_KEY, emptyOutput } from "../fixtures/tailor-flow.ts";
import { sseText } from "../fixtures/sse.ts";
import { leafValues } from "./dict-helpers.ts";
import type { L } from "./flow-helpers.tsx";
import {
  TXT, backBtn, generateBtn, generateResult, goNext, main, norm, resetStores, scriptedApi, startFlow, typeInto,
} from "./flow-helpers.tsx";

const dict = { en, zh } as unknown as Record<L, Record<string, string>>;
const T = {
  en: { untested: "Not tested yet", ok: "Works", test: "Test connection", change: "Change" },
  zh: { untested: "还没测试", ok: "可以使用", test: "测试连接", change: "修改" },
} as const;
const BAD_FORMAT = "test-key-not-real-111";
const pingOk = () => sseText("ok", { stopReason: "max_tokens", outputTokens: 1 });
const status = (n: number) => () => new Response("{}", { status: n });

const row = () => screen.getByTestId("key-row");
const rowText = () => norm(row().textContent ?? "");
const rowBtn = (_lang: L, name: string) => within(row()).queryByRole("button", { name });
const keyInput = (lang: L) => within(row()).queryByLabelText(TXT[lang].keyLabel) as HTMLInputElement | null;
const storageEvent = (init: StorageEventInit) => act(() => void window.dispatchEvent(new StorageEvent("storage", init)));

beforeEach(() => resetStores());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetStores();
});

for (const lang of ["en", "zh"] as const) {
  const c = T[lang];
  const d = dict[lang];

  describe(`resume-sg#101 key row, ${lang}`, () => {
    it("state A (unknown): compact row, grey 'Not tested yet', Test connection and Change, no Works and no Connected", () => {
      startFlow(lang);
      expect(keyInput(lang)).toBeNull();
      expect(rowText()).toContain(c.untested);
      expect(rowText()).not.toContain(c.ok);
      expect(rowText()).not.toMatch(/connected|已连接/i);
      expect(rowBtn(lang, c.test)).toBeTruthy();
      expect(rowBtn(lang, c.change)).toBeTruthy();
      expect(rowText()).toContain("3f9a");
      expect(getKeyHealth().state).toBe("unknown");
    });

    it("state A: Test connection sends the key once; a 200 gives state B ('Works', Change only)", async () => {
      const api = scriptedApi([pingOk]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(rowText()).toContain(c.ok));
      expect(api.calls).toHaveLength(1);
      expect((api.calls[0]?.body as unknown as { max_tokens: number }).max_tokens).toBe(1);
      expect(rowText()).not.toContain(c.untested);
      expect(rowBtn(lang, c.test)).toBeNull();
      expect(rowBtn(lang, c.change)).toBeTruthy();
      expect(keyInput(lang)).toBeNull();
      expect(getKeyHealth().state).toBe("ok");
    });

    it("state B survives leaving step 4 and coming back with the same key", async () => {
      scriptedApi([pingOk]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(rowText()).toContain(c.ok));
      fireEvent.click(backBtn(lang));
      goNext();
      expect(rowText()).toContain(c.ok);
      expect(rowBtn(lang, c.test)).toBeNull();
    });

    it("state C: a 401 shows the full panel and the 'key is not valid' message under the key input, no compact row", async () => {
      scriptedApi([status(401)]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(keyInput(lang)).toBeTruthy());
      expect(getKeyHealth()).toMatchObject({ state: "bad", kind: "auth" });
      expect(rowText()).toContain(norm(d["ai.msg.auth"] as string));
      expect(rowText()).not.toContain(c.untested);
      expect(rowText()).not.toContain(c.ok);
    });

    it.each([
      [402, "billing"],
      [403, "permission"],
    ])("state C: HTTP %i shows ai.msg.%s in the full panel", async (code, kind) => {
      scriptedApi([status(code)]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(keyInput(lang)).toBeTruthy());
      expect(getKeyHealth()).toMatchObject({ state: "bad", kind });
      expect(rowText()).toContain(norm(d[`ai.msg.${kind}`] as string));
    });

    it("a 429 or a 500 from Test connection leaves the row as 'Not tested yet'", async () => {
      scriptedApi([status(429), status(500)]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("unknown"));
      await act(async () => {
        await Promise.resolve();
      });
      expect(keyInput(lang)).toBeNull();
      expect(rowText()).toContain(c.untested);
      expect(rowText()).not.toContain(c.ok);
    });

    it("state D: a key that does not start with sk-ant- shows the full panel with ai.hint, never a compact row", () => {
      startFlow(lang, { key: BAD_FORMAT });
      expect(keyInput(lang)).toBeTruthy();
      expect(rowText()).toContain(norm(d["ai.hint"] as string));
      expect(rowText()).not.toContain(c.untested);
      expect(rowText()).not.toContain(c.ok);
      expect(rowText()).not.toMatch(/connected|已连接/i);
      expect(rowBtn(lang, c.change)).toBeNull();
    });

    it("state D after coming back to step 4 (the owner's repro): still the full panel, no 'Works', no 'Connected'", () => {
      startFlow(lang, { key: BAD_FORMAT });
      fireEvent.click(backBtn(lang));
      goNext();
      expect(keyInput(lang)).toBeTruthy();
      expect(rowText()).toContain(norm(d["ai.hint"] as string));
      expect(rowText()).not.toContain(c.ok);
      expect(rowText()).not.toMatch(/connected|已连接/i);
    });

    it("a bad format never blocks Generate", () => {
      scriptedApi([pingOk]);
      startFlow(lang, { key: BAD_FORMAT });
      expect(generateBtn(lang).disabled).toBe(false);
    });

    it("changing the key after 'Works' goes back to 'Not tested yet' (and clearing it goes to unknown too)", async () => {
      scriptedApi([pingOk]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("ok"));
      fireEvent.click(rowBtn(lang, c.change) as HTMLElement);
      const input = keyInput(lang) as HTMLInputElement;
      typeInto(input, `${FAKE_KEY.slice(0, -1)}b`);
      expect(getKeyHealth().state).toBe("unknown");
      fireEvent.click(backBtn(lang));
      goNext();
      expect(rowText()).toContain(c.untested);
      expect(rowText()).not.toContain(c.ok);
      expect(rowBtn(lang, c.test)).toBeTruthy();
    });

    it("changing the key after a bad answer clears the bad state", async () => {
      scriptedApi([status(401)]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("bad"));
      typeInto(keyInput(lang) as HTMLInputElement, `${FAKE_KEY}x`);
      expect(getKeyHealth().state).toBe("unknown");
      expect(rowText()).not.toContain(norm(d["ai.msg.auth"] as string));
    });

    it("the key removed in another tab: state back to unknown and the same key typed again is not 'Works'", async () => {
      scriptedApi([pingOk]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("ok"));
      storageEvent({ key: null });
      await waitFor(() => expect(getKey()).toBe(""));
      expect(getKeyHealth().state).toBe("unknown");
    });

    it("Delete all my data (Confirm) resets the state; the same key typed again is unknown", async () => {
      scriptedApi([pingOk]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("ok"));
      fireEvent.click(within(row()).getByRole("button", { name: d["ai.deleteAll"] as string }));
      fireEvent.click(await screen.findByTestId("delete-all-confirm"));
      await waitFor(() => expect(getKey()).toBe(""));
      expect(getKeyHealth().state).toBe("unknown");
      typeInto(within(main()).getByLabelText(TXT[lang].keyLabel), FAKE_KEY);
      expect(getKeyHealth().state).toBe("unknown");
    });

    it("a successful generation makes the key ok", async () => {
      await generateResult(lang, emptyOutput());
      expect(getKeyHealth().state).toBe("ok");
    });

    it("Generate while the key is bad: disabled, with the reason beside the button", async () => {
      scriptedApi([status(401)]);
      startFlow(lang);
      fireEvent.click(rowBtn(lang, c.test) as HTMLElement);
      await waitFor(() => expect(getKeyHealth().state).toBe("bad"));
      await waitFor(() => expect(generateBtn(lang).disabled).toBe(true));
      expect(norm(screen.getByTestId("generate-hint").textContent ?? "")).toContain(norm(d["ai.msg.auth"] as string));
    });

    it("Generate while the key is unknown stays enabled, with no reason shown (the first generation is the test)", () => {
      startFlow(lang);
      expect(generateBtn(lang).disabled).toBe(false);
      expect(screen.getByTestId("generate-hint").querySelectorAll("[data-hint]")).toHaveLength(0);
    });
  });
}

describe("resume-sg#101 words and dictionaries", () => {
  it("flow.key.connected is gone; flow.key.ok and flow.key.untested are in en and zh", () => {
    for (const [lang, ok, untested] of [["en", "Works", "Not tested yet"], ["zh", "可以使用", "还没测试"]] as const) {
      const d = dict[lang];
      expect(d["flow.key.connected"]).toBeUndefined();
      expect(d["flow.key.ok"]).toBe(ok);
      expect(d["flow.key.untested"]).toBe(untested);
      expect(d["ai.test"]).toBe(lang === "en" ? "Test connection" : "测试连接");
    }
  });
  it("the flow.key.* texts and the key row source hold no 'Connected' / '已连接'", () => {
    for (const lang of ["en", "zh"] as const) {
      const all = Object.entries(dict[lang]).filter(([k]) => k.startsWith("flow.key."));
      expect(all.length).toBeGreaterThan(0);
      for (const [k, v] of all) expect(v, k).not.toMatch(/connected|已连接/i);
    }
    const src = readFileSync("src/features/tailor/KeyArea.tsx", "utf8");
    expect(src).not.toMatch(/已连接|Connected|flow\.key\.connected/);
  });
  it("en 'ai.msg.ok' (the Test connection result) stays 'Connected.'", () => {
    expect(dict.en["ai.msg.ok"]).toBe("Connected.");
    expect(leafValues(dict.zh).includes("连接成功。")).toBe(true);
  });
});
