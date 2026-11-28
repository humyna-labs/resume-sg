// Fixtures for resume-sg#49 (name mask). Fictional people, companies and schools only.
import type { MaskRow } from "../../src/ai/mask.ts";
import type { TailorOutput } from "../../src/ai/types.ts";
import { emptyOutput } from "./tailor-flow.ts";
import { sseText } from "./sse.ts";

export const PERSON = "Alex Example";
export const COMPANY = "Acme Example Ltd";
export const COMPANY_SHOW = "Acme Demo Pte Ltd";
export const SCHOOL = "Northbridge Demo University";
export const SCHOOL_SHOW = "Northbridge Sample University";

export const ORIGINAL = [
  "Alex Example",
  "Backend Engineer, Acme Example Ltd, 2020 - 2023",
  "- Built the settlement service for 3 teams.",
  "BSc Computing, Northbridge Demo University, 2016 - 2020",
].join("\n");
export const JD = "Acme Example Ltd is hiring a Backend Engineer.\nYou will work with Kafka and idempotent APIs.";

export const ROWS: MaskRow[] = [
  { type: "person", written: PERSON },
  { type: "company", written: COMPANY, showAs: COMPANY_SHOW },
  { type: "school", written: SCHOOL, showAs: SCHOOL_SHOW },
];
export const WRITTEN = [PERSON, COMPANY, SCHOOL];

/** The masked resume and JD the model is expected to receive for ROWS. */
export const MASKED_ORIGINAL = ORIGINAL.replace(PERSON, "[[PERSON_1]]").replace(COMPANY, "[[COMPANY_1]]").replace(SCHOOL, "[[SCHOOL_1]]");
export const MASKED_JD = JD.replace(COMPANY, "[[COMPANY_1]]");

/** A valid TailorOutput as the model writes it for ROWS: tokens in every field, sources copied from the masked original. */
export function maskedOutput(): TailorOutput {
  const o = emptyOutput();
  o.resume.basics.name = "[[PERSON_1]]";
  o.resume.summary = "Backend engineer who worked at [[COMPANY_1]].";
  o.resume.experience = [
    {
      id: "e1", company: "[[COMPANY_1]]", title: "Backend Engineer", location: "", start: "2020", end: "2023",
      source: "Backend Engineer, [[COMPANY_1]], 2020 - 2023",
      bullets: [{ text: "Built the settlement service for 3 teams.", source: "- Built the settlement service for 3 teams." }],
    },
  ];
  o.resume.education = [
    { id: "d1", school: "[[SCHOOL_1]]", degree: "BSc Computing", start: "2016", end: "2020", details: [], source: "BSc Computing, [[SCHOOL_1]], 2016 - 2020" },
  ];
  o.changes = [{ where: "experience[0]", what: "Kept the role at [[COMPANY_1]] first." }];
  return o;
}

/** The same output after the restore of section 3. */
export function restoredOutput(): TailorOutput {
  const o = maskedOutput();
  o.resume.basics.name = PERSON;
  o.resume.summary = `Backend engineer who worked at ${COMPANY_SHOW}.`;
  const e = o.resume.experience[0];
  if (e) {
    e.company = COMPANY_SHOW;
    e.source = `Backend Engineer, ${COMPANY}, 2020 - 2023`;
  }
  const d = o.resume.education[0];
  if (d) {
    d.school = SCHOOL_SHOW;
    d.source = `BSc Computing, ${SCHOOL}, 2016 - 2020`;
  }
  o.changes = [{ where: "experience[0]", what: `Kept the role at ${COMPANY_SHOW} first.` }];
  return o;
}

/** The near misses of brief v7.1 section 3, each put in the summary of an otherwise valid output. */
export const NEAR_MISSES = ["[[COMPANY 1]]", "[COMPANY_1]", "COMPANY_1", "[[公司_1]]", "[[COMPANY_9]]"] as const;
export function withSummary(text: string): TailorOutput {
  const o = maskedOutput();
  o.resume.summary = `Backend engineer who worked at ${text}.`;
  return o;
}

export const okResponse = (o: TailorOutput): Response => sseText(JSON.stringify(o));

export interface Seen {
  system: string;
  user: string;
  raw: string;
}
/** A fake fetch that answers from a list (the last answer repeats) and records every request body. */
export function fakeFetch(answers: (() => Response)[]) {
  const seen: Seen[] = [];
  const fn = async (_url: unknown, init?: RequestInit): Promise<Response> => {
    const raw = String(init?.body ?? "{}");
    const b = JSON.parse(raw) as { system: string; messages: { content: string }[] };
    seen.push({ system: b.system, user: b.messages[0]?.content ?? "", raw });
    const f = answers[Math.min(seen.length - 1, answers.length - 1)];
    return (f as () => Response)();
  };
  return { fn, seen };
}
