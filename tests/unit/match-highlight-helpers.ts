// Shared by the resume-sg#76 tests. The prepared analysis of an example case, wherever the builder put it on the case.
import type { MatchOutput } from "../../src/ai/types.ts";
import type { SampleCase } from "../fixtures/sample-cases.ts";

export function preparedMatch(c: SampleCase): MatchOutput | undefined {
  return Object.values(c as unknown as Record<string, unknown>).find(
    (v): v is MatchOutput => typeof v === "object" && v !== null && Array.isArray((v as { requirements?: unknown }).requirements),
  );
}
