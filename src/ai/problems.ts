// Problems of a model output, as structured objects. The path is built by a validator from schema key names and array
// indices only, never from model text; the code is one of a fixed list.
export type ProblemCode = "json" | "missing-key" | "unexpected-key" | "type" | "too-long" | "count" | "enum" | "order" | "token";

export interface Problem {
  path: string;
  code: ProblemCode;
}

export const PROBLEM_CODES: readonly ProblemCode[] = ["json", "missing-key", "unexpected-key", "type", "too-long", "count", "enum", "order", "token"];

/** The output is not valid. The message holds paths and codes only. */
export class OutputProblemsError extends Error {
  readonly problems: Problem[];
  constructor(problems: Problem[]) {
    super(problems.length === 0 ? "The answer is not valid." : problems.map((p) => `${p.path}: ${p.code}`).join("\n"));
    this.name = "OutputProblemsError";
    this.problems = problems;
  }
}

/** At most 12 paths of the problems, each clipped to 40 characters of [A-Za-z0-9_.[]]; empty paths are left out. */
export function problemPathList(problems: Problem[]): string[] {
  return problems
    .map((p) => p.path.replace(/[^A-Za-z0-9_.[\]]/g, "").slice(0, 40))
    .filter((p) => p !== "")
    .slice(0, 12);
}
