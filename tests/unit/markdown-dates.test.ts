/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are fixed by the fixtures */
// resume-sg#75 (md-dates): in the exported Markdown the date joins the end of its heading line, after " · ".
// Four places: experience, a project nested under an experience, a loose project, education. Synthetic data only.
import { describe, expect, it } from "vitest";
import { SAMPLE_CASES } from "../../src/examples/index.ts";
import { toMarkdown } from "../../src/export/markdown.ts";
import { emptyResume } from "../../src/resume/model.ts";
import type { Experience, Project, Resume, SectionId } from "../../src/resume/model.ts";

const lines = (md: string) => md.split("\n");
const base = (name = "Zed Sample"): Resume => ({ ...emptyResume(), basics: { ...emptyResume().basics, name } });
const exp = (o: Partial<Experience>): Experience => ({ id: "e1", company: "", title: "", location: "", start: "", end: "", bullets: [], ...o });
const proj = (o: Partial<Project>): Project => ({ id: "p1", name: "", role: "", org: "", start: "", end: "", tech: [], bullets: [], experienceId: "", ...o });

describe("criterion 1: the date ends the heading line, after ' · ' (four places, en and zh)", () => {
  it("experience, en: '### Lead Backend Engineer — Harborline Payments · Mar 2021 – Present'", () => {
    const r = base();
    r.experience = [exp({ title: "Lead Backend Engineer", company: "Harborline Payments", start: "2021-03", end: "", bullets: ["Built a payment API."] })];
    const md = toMarkdown(r, "en");
    expect(lines(md)).toContain("### Lead Backend Engineer — Harborline Payments · Mar 2021 – Present");
    expect(lines(md)).not.toContain("Mar 2021 – Present");
  });
  it("experience, zh: '### 后端工程师\u3000星河科技 · 2017.07 – 2021.02'", () => {
    const r = base();
    r.experience = [exp({ title: "后端工程师", company: "星河科技", start: "2017-07", end: "2021-02", bullets: ["负责结算服务。"] })];
    const md = toMarkdown(r, "zh");
    expect(lines(md)).toContain("### 后端工程师\u3000星河科技 · 2017.07 – 2021.02");
    expect(lines(md)).not.toContain("2017.07 – 2021.02");
  });
  it("a project nested under an experience, en and zh (one level below the role heading)", () => {
    const r = base();
    r.experience = [exp({ id: "e1", title: "Engineer", company: "Example Co", start: "2020-01", end: "2022-12", bullets: ["Did work."] })];
    r.projects = [proj({ name: "Route Review", role: "Lead", start: "2022-01", end: "2022-06", experienceId: "e1", bullets: ["Mapped routes."] })];
    const en = toMarkdown(r, "en");
    expect(lines(en)).toContain("### Engineer — Example Co · Jan 2020 – Dec 2022");
    expect(lines(en)).toContain("#### Route Review — Lead · Jan 2022 – Jun 2022");
    expect(lines(en)).not.toContain("Jan 2022 – Jun 2022");
    const zh = toMarkdown(r, "zh");
    expect(lines(zh)).toContain("#### Route Review\u3000Lead · 2022.01 – 2022.06");
    expect(lines(zh)).not.toContain("2022.01 – 2022.06");
  });
  it("a project listed on its own, en and zh", () => {
    const r = base();
    r.projects = [proj({ name: "Dock Planner", role: "Owner", start: "2023-02", end: "2023-08", bullets: ["Cut waiting time."] })];
    expect(lines(toMarkdown(r, "en"))).toContain("### Dock Planner — Owner · Feb 2023 – Aug 2023");
    expect(lines(toMarkdown(r, "zh"))).toContain("### Dock Planner\u3000Owner · 2023.02 – 2023.08");
    expect(toMarkdown(r, "en")).not.toMatch(/^Feb 2023 – Aug 2023$/m);
  });
  it("education, en and zh: '### Example University — B.Eng. Computer Science · 2011 – 2015'", () => {
    const r = base();
    r.education = [{ id: "d1", school: "Example University", degree: "B.Eng. Computer Science", start: "2011", end: "2015", details: [] }];
    expect(lines(toMarkdown(r, "en"))).toContain("### Example University — B.Eng. Computer Science · 2011 – 2015");
    expect(lines(toMarkdown(r, "zh"))).toContain("### Example University\u3000B.Eng. Computer Science · 2011 – 2015");
    expect(lines(toMarkdown(r, "en"))).not.toContain("2011 – 2015");
  });
});

describe("criterion 2: several roles at one company", () => {
  const roles = (): Experience[] => [
    exp({ id: "a", title: "Lead Backend Engineer", company: "Harborline Payments", start: "2021-03", end: "", bullets: ["Built the API."] }),
    exp({ id: "b", title: "Senior Software Engineer", company: "Harborline Payments", start: "2018-01", end: "2021-02", bullets: ["Moved services."] }),
  ];
  it("en: the company alone on a ### line, each role on a #### line with its date", () => {
    const r = base();
    r.experience = roles();
    const l = lines(toMarkdown(r, "en"));
    expect(l).toContain("### Harborline Payments");
    expect(l).toContain("#### Lead Backend Engineer · Mar 2021 – Present");
    expect(l).toContain("#### Senior Software Engineer · Jan 2018 – Feb 2021");
    expect(l.filter((x) => x.includes("Harborline Payments"))).toHaveLength(1);
  });
  it("zh: the same shape with zh dates", () => {
    const r = base();
    r.experience = roles();
    const l = lines(toMarkdown(r, "zh"));
    expect(l).toContain("### Harborline Payments");
    expect(l).toContain("#### Lead Backend Engineer · 2021.03 – 至今");
    expect(l).toContain("#### Senior Software Engineer · 2018.01 – 2021.02");
  });
});

describe("criterion 3: no heading text, and no date", () => {
  it("an experience with no title and no company keeps its date on a line of its own", () => {
    const r = base();
    r.experience = [exp({ start: "2021-03", end: "", bullets: ["Built the API."] })];
    const md = toMarkdown(r, "en");
    expect(lines(md)).toContain("Mar 2021 – Present");
    expect(md).not.toMatch(/^#{3,} /m);
    expect(md).not.toContain(" · Mar 2021");
  });
  it("an education entry with no school and no degree keeps its date on a line of its own", () => {
    const r = base();
    r.education = [{ id: "d1", school: "", degree: "", start: "2011", end: "2015", details: ["Honours"] }];
    const md = toMarkdown(r, "en");
    expect(lines(md)).toContain("2011 – 2015");
    expect(md).not.toMatch(/^#{3,} /m);
  });
  it("an entry with no date gets no ' · ' after its heading (experience, nested project, loose project, education)", () => {
    const r = base();
    r.experience = [exp({ id: "e1", title: "Engineer", company: "Example Co", start: "", end: "", bullets: ["Did work."] })];
    r.projects = [
      proj({ id: "p1", name: "Nested Thing", role: "Lead", experienceId: "e1", bullets: ["x."] }),
      proj({ id: "p2", name: "Loose Thing", role: "Owner", bullets: ["y."] }),
    ];
    r.education = [{ id: "d1", school: "Example University", degree: "BSc", start: "", end: "", details: [] }];
    const l = lines(toMarkdown(r, "en"));
    expect(l).toContain("### Engineer — Example Co");
    expect(l).toContain("#### Nested Thing — Lead");
    expect(l).toContain("### Loose Thing — Owner");
    expect(l).toContain("### Example University — BSc");
    expect(l.filter((x) => /^#{3,} /.test(x) && x.endsWith(" ·") )).toHaveLength(0);
  });
});

describe("criterion 4: the date is still escaped; no HTML for alignment", () => {
  const risky = (): Resume => {
    const r = base();
    r.experience = [exp({ title: "Engineer", company: "Example Co", start: "*soon*", end: "<b>[x](https://example.com)_", bullets: ["Did work."] })];
    return r;
  };
  it("characters of the date cannot make a link, emphasis or tag", () => {
    const md = toMarkdown(risky(), "en");
    const h = lines(md).find((x) => x.startsWith("### Engineer"))!;
    expect(h).toBeTruthy();
    expect(h).toContain(" · ");
    const syntax = h.replace(/\\[\s\S]/g, "");
    expect(syntax).not.toMatch(/[*<>[\]_`]/);
    expect(h).toContain("soon");
    expect(h).toContain("https://example.com");
  });
  it("no span, float, style, align or other HTML appears in the export of a dated resume", () => {
    const r = base();
    r.experience = [exp({ title: "Engineer", company: "Example Co", start: "2021-03", end: "", bullets: ["Did work."] })];
    r.education = [{ id: "d1", school: "Example University", degree: "BSc", start: "2011", end: "2015", details: [] }];
    for (const lang of ["en", "zh"] as const) {
      const md = toMarkdown(r, lang);
      expect(md).toContain(" · ");
      expect(md).not.toMatch(/<|float|style=|align=/i);
    }
  });
});

describe("criterion 5: full Markdown snapshots of the two examples", () => {
  const resumeOf = (id: string): Resume => {
    const c = SAMPLE_CASES.find((x) => x.id === id)!;
    const s = c.output.resume;
    return {
      ...emptyResume(),
      basics: s.basics,
      summary: s.summary,
      experience: s.experience.map((e) => ({ id: e.id, company: e.company, title: e.title, location: e.location, start: e.start, end: e.end, bullets: e.bullets.map((b) => b.text) })),
      education: s.education.map((e) => ({ id: e.id, school: e.school, degree: e.degree, start: e.start, end: e.end, details: [] })),
      certificates: s.certificates.map((x) => x.text),
      skills: s.skills,
      languages: s.languages,
      order: s.order as SectionId[],
    };
  };

  it("backend-en", () => {
    const expected = `# Jamie Lin

Lead Backend Engineer · Payments and settlement

jamie.lin@example.com · +65 9000 0000 · github.com/jamielin-example

## Summary

Backend engineer with 9 years in fintech, building payment and settlement services in Java and Kotlin, event-driven systems on Kafka and safer releases, and mentoring engineers.

## Experience

### Lead Backend Engineer — Harborline Payments · Mar 2021 – Present

- Redesigned the settlement service, cutting end-of-day batch time from 4 hours to 35 minutes.
- Built an idempotent payment API (idempotency keys) that handles 1,200 transactions per second at peak.
- Introduced contract tests and canary releases; production incidents fell 40% year on year.
- Mentored 5 engineers, two of whom were promoted to senior.

### Senior Software Engineer — Lumen Fintech · Jul 2017 – Feb 2021

- Moved 14 services from a monolith to Kafka events with zero downtime.
- Reduced p99 latency of the account service from 480 ms to 120 ms.
- Built the risk-rule engine used by 3 product lines.

### Software Engineer — Eastgate Bank Technology · Jul 2015 – Jun 2017

- Built reconciliation jobs for card transactions, reducing manual checks by 60%.

## Education

### Example University — B.Eng. Computer Science · 2011 – 2015

## Skills

- Languages: Java, Kotlin, SQL
- Backend: Spring Boot, Kafka, gRPC
- Cloud: AWS, Docker, Kubernetes

## Certificates

- AWS Certified Solutions Architect – Associate (2022)

## Languages

English, Mandarin
`;
    expect(toMarkdown(resumeOf("backend-en"), "en")).toBe(expected);
  });

  it("growth-zh", () => {
    const expected = `# 王小雨

高级用户运营 · 电商用户增长

xiaoyu.wang@example.com · +65 9000 0001

## 个人简介

专注电商新用户增长和首单转化：策划 12 场拉新活动，新增注册用户 18 万；首单转化率从 6.2% 提升到 9.1%；流失用户 30 天召回率提升 35%。每周用 SQL 做数据复盘，做过 A/B 测试，参与过东南亚站点上线运营，英语可作为工作语言。

## 工作经历

### 高级用户运营\u3000青禾生活 · 2021.07 – 至今

- 优化新人首单流程，与设计协作改版落地页，首单转化率从 6.2% 提升到 9.1%。
- 策划 12 场新用户拉新活动，新增注册用户 18 万。
- 搭建流失用户的短信和推送召回策略，30 天召回率提升 35%。
- 每周用 SQL 和数据看板复盘，向产品提出 20 多条改进建议。

### 运营助理\u3000北岸科技 · 2019.07 – 2021.06

- 参与东南亚站点上线运营，负责英文活动页的文案和排期。
- 完成 3 次 A/B 测试，验证优惠券面额对下单的影响。

## 教育背景

### 示例财经大学\u3000市场营销 管理学学士 · 2015 – 2019

## 专业技能

- 数据分析：SQL、Excel、数据看板
- 实验：A/B 测试
- 设计协作：Figma

## 语言

英语（工作语言）；普通话（母语）
`;
    expect(toMarkdown(resumeOf("growth-zh"), "zh")).toBe(expected);
  });
});
