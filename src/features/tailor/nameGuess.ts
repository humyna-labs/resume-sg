// Prefill for "Add to the name table" (resume-sg#49 section 4): the company or school name as the original writes it,
// guessed from the entry's source lines. A guess only: when nothing fits it returns "" and the user types the name.
const COMPANY = /(公司|集团|企业|银行|科技|Ltd|Limited|Inc|Corp|Co\.|LLC|Pte|GmbH|Group|Company|Bank)/i;
const SCHOOL = /(大学|学院|学校|研究院|University|College|School|Institute|Academy)/i;
const STRONG = /\s*[·|,，、;；–—/\t]\s*|\s+-\s+|\s{2,}/;
const HAN = /\p{Script=Han}/u;

export function guessWritten(source: string, type: "company" | "school"): string {
  const re = type === "school" ? SCHOOL : COMPANY;
  for (const line of source.split(/\r?\n/)) {
    for (const seg of line.split(STRONG)) {
      const s = seg.trim().replace(/^[-*•#>\s]+/, "");
      if (s === "") continue;
      const pieces = HAN.test(s) ? s.split(/\s+/) : [s];
      for (const piece of pieces) if (piece !== "" && re.test(piece)) return piece.slice(0, 80);
    }
  }
  return "";
}
