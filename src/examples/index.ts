// The two sample cases (brief v5.2, sample-cases.md): a base resume, a job description and the prepared result,
// in the fact-check format (every `source` is an exact substring of `original`). Synthetic people only.
import type { OutputLang, TailorMode } from "../ai/tailor.ts";
import type { MatchOutput, SourcedResume, TailorOutput } from "../ai/types.ts";

export interface SampleCase {
  id: string;
  label: string;
  original: string;
  jd: string;
  /** Phrases of the job description that the example page highlights. */
  keyPhrases: string[];
  mode: TailorMode;
  lang: OutputLang;
  output: TailorOutput;
  /** The prepared match analysis (resume-sg#76); every quote is verbatim from `jd` and `original`. */
  match: MatchOutput;
}

/** The `model` stored with a prepared result: it marks the result as an example, also after a reload. */
export const EXAMPLE_MODEL = "example";

const empty = (): SourcedResume => ({
  basics: { name: "", headline: "", email: "", phone: "", location: "", links: [] },
  summary: "",
  experience: [],
  projects: [],
  education: [],
  certificates: [],
  skills: [],
  extras: [],
  languages: [],
  order: [],
});

// ---------------------------------------------------------------- Case 1 (English)
const original1 = `Jamie Lin — Backend Engineer
jamie.lin@example.com · +65 9000 0000 · github.com/jamielin-example
Summary: Backend engineer with 9 years of experience in fintech. I like building reliable systems and working with people.
Experience:
1. Lead Backend Engineer — Harborline Payments — Mar 2021 – Present
   - Redesigned the settlement service; end-of-day batch time went from 4 hours to 35 minutes.
   - Built a payment API with idempotency keys; it handles 1,200 transactions per second at peak.
   - Introduced contract tests and canary releases; production incidents fell 40% year on year.
   - Mentored 5 engineers; two were promoted to senior.
   - Organised the company hackathon for 60 participants.
   - Maintained the team's wiki and onboarding pages.
2. Senior Software Engineer — Lumen Fintech — Jul 2017 – Feb 2021
   - Built the risk-rule engine used by 3 product lines.
   - Moved 14 services from a monolith to Kafka events with zero downtime.
   - Reduced p99 latency of the account service from 480 ms to 120 ms.
   - Wrote internal tools for log search.
3. Software Engineer — Eastgate Bank Technology — Jul 2015 – Jun 2017
   - Built reconciliation jobs for card transactions; manual checks fell by 60%.
   - Supported the release of a mobile banking feature.
Education: B.Eng. Computer Science — Example University — 2011 – 2015
Skills: Java, Kotlin, SQL, Spring Boot, Kafka, gRPC, AWS, Docker, Kubernetes, React
Certificates: AWS Certified Solutions Architect – Associate (2022)
Languages: English, Mandarin
`;

const jd1 = `Kestrel Pay — Senior Backend Engineer, Payments Platform
You will own backend services that move money for our merchants.
Requirements:
- 6+ years building backend services in Java or Kotlin
- Experience with payment, settlement or ledger systems
- Event-driven architecture with Kafka, and designing idempotent APIs
- Improving reliability: testing strategy, safe releases, observability
- Mentoring other engineers
Nice to have: AWS, Kubernetes
`;

function output1(): TailorOutput {
  const resume = empty();
  resume.basics = {
    name: "Jamie Lin",
    headline: "Lead Backend Engineer · Payments and settlement",
    email: "jamie.lin@example.com",
    phone: "+65 9000 0000",
    location: "",
    links: ["github.com/jamielin-example"],
  };
  resume.summary =
    "Backend engineer with 9 years in fintech, building payment and settlement services in Java and Kotlin, event-driven systems on Kafka and safer releases, and mentoring engineers.";
  resume.experience = [
    {
      id: "e1",
      company: "Harborline Payments",
      title: "Lead Backend Engineer",
      location: "",
      start: "Mar 2021",
      end: "Present",
      source: "Lead Backend Engineer — Harborline Payments — Mar 2021 – Present",
      bullets: [
        {
          text: "Redesigned the settlement service, cutting end-of-day batch time from 4 hours to 35 minutes.",
          source: "Redesigned the settlement service; end-of-day batch time went from 4 hours to 35 minutes.",
        },
        {
          text: "Built an idempotent payment API (idempotency keys) that handles 1,200 transactions per second at peak.",
          source: "Built a payment API with idempotency keys; it handles 1,200 transactions per second at peak.",
        },
        {
          text: "Introduced contract tests and canary releases; production incidents fell 40% year on year.",
          source: "Introduced contract tests and canary releases; production incidents fell 40% year on year.",
        },
        { text: "Mentored 5 engineers, two of whom were promoted to senior.", source: "Mentored 5 engineers; two were promoted to senior." },
      ],
    },
    {
      id: "e2",
      company: "Lumen Fintech",
      title: "Senior Software Engineer",
      location: "",
      start: "Jul 2017",
      end: "Feb 2021",
      source: "Senior Software Engineer — Lumen Fintech — Jul 2017 – Feb 2021",
      bullets: [
        {
          text: "Moved 14 services from a monolith to Kafka events with zero downtime.",
          source: "Moved 14 services from a monolith to Kafka events with zero downtime.",
        },
        {
          text: "Reduced p99 latency of the account service from 480 ms to 120 ms.",
          source: "Reduced p99 latency of the account service from 480 ms to 120 ms.",
        },
        { text: "Built the risk-rule engine used by 3 product lines.", source: "Built the risk-rule engine used by 3 product lines." },
      ],
    },
    {
      id: "e3",
      company: "Eastgate Bank Technology",
      title: "Software Engineer",
      location: "",
      start: "Jul 2015",
      end: "Jun 2017",
      source: "Software Engineer — Eastgate Bank Technology — Jul 2015 – Jun 2017",
      bullets: [
        {
          text: "Built reconciliation jobs for card transactions, reducing manual checks by 60%.",
          source: "Built reconciliation jobs for card transactions; manual checks fell by 60%.",
        },
      ],
    },
  ];
  resume.education = [
    {
      id: "d1",
      school: "Example University",
      degree: "B.Eng. Computer Science",
      start: "2011",
      end: "2015",
      details: [],
      source: "B.Eng. Computer Science — Example University — 2011 – 2015",
    },
  ];
  resume.certificates = [
    { text: "AWS Certified Solutions Architect – Associate (2022)", source: "AWS Certified Solutions Architect – Associate (2022)" },
  ];
  resume.skills = [
    { id: "s1", name: "Languages", items: ["Java", "Kotlin", "SQL"] },
    { id: "s2", name: "Backend", items: ["Spring Boot", "Kafka", "gRPC"] },
    { id: "s3", name: "Cloud", items: ["AWS", "Docker", "Kubernetes"] },
  ];
  resume.languages = ["English", "Mandarin"];
  resume.order = ["summary", "experience", "education", "skills", "certificates", "languages"];
  return {
    resume,
    changes: [
      { where: "Headline", what: "Now your current title plus the payments focus of this job." },
      { where: "Summary", what: "Rewritten for this job (payments, settlement, Kafka, reliability, mentoring)." },
      {
        where: "Harborline Payments",
        what: 'Settlement and payment API first; "idempotent" is the job description\'s word for what you built with idempotency keys.',
      },
      { where: "Lumen Fintech", what: "The Kafka migration moved first." },
      { where: "Eastgate Bank Technology", what: "One bullet." },
      { where: "Skills", what: "Grouped, with the job's skills first." },
    ],
    notIncluded: [
      { source: "Jamie Lin — Backend Engineer" },
      { source: "jamie.lin@example.com · +65 9000 0000 · github.com/jamielin-example" },
      { source: "Summary: Backend engineer with 9 years of experience in fintech. I like building reliable systems and working with people." },
      { source: "Organised the company hackathon for 60 participants." },
      { source: "Maintained the team's wiki and onboarding pages." },
      { source: "Wrote internal tools for log search." },
      { source: "Supported the release of a mobile banking feature." },
      { source: "Skills: Java, Kotlin, SQL, Spring Boot, Kafka, gRPC, AWS, Docker, Kubernetes, React" },
      { source: "Languages: English, Mandarin" },
    ],
  };
}

// ---------------------------------------------------------------- Case 2 (中文)
const original2 = `王小雨 · 求职意向：运营
xiaoyu.wang@example.com · +65 9000 0001
自我评价：工作认真负责，学习能力强，有团队精神，性格开朗。
工作经历：
1. 高级用户运营 · 青禾生活（电商平台）· 2021.07 – 至今
   - 负责新用户拉新活动，策划了 12 场活动，新增注册用户 18 万。
   - 优化新人首单流程，和设计一起改版落地页，首单转化率从 6.2% 提升到 9.1%。
   - 搭建流失用户的短信和推送召回策略，30 天召回率提升 35%。
   - 每周用 SQL 和数据看板做复盘，给产品提了 20 多条改进建议。
   - 负责公司公众号日常更新。
   - 组织部门年会。
2. 运营助理 · 北岸科技 · 2019.07 – 2021.06
   - 参与东南亚站点的上线运营，负责英文活动页的文案和排期。
   - 做过 3 次 A/B 测试，测试优惠券面额对下单的影响。
   - 整理用户反馈，每月输出反馈报告。
教育背景：市场营销 管理学学士 · 示例财经大学 · 2015 – 2019
技能：SQL、Excel、A/B 测试、数据看板、Figma、剪映
语言：英语（工作语言）、普通话（母语）
`;

const jd2 = `岚帆商城 · 增长运营经理（跨境电商）
职责：
- 负责新用户增长和首单转化
- 策划拉新和召回活动，并做复盘
- 用数据分析定位转化问题，会用 SQL
- 与产品、设计协作优化落地页
要求：
- 3 年以上电商用户增长或运营经验
- 有 A/B 测试经验
- 有跨境或海外市场经验优先；英语可作为工作语言
`;

function output2(): TailorOutput {
  const resume = empty();
  resume.basics = {
    name: "王小雨",
    headline: "高级用户运营 · 电商用户增长",
    email: "xiaoyu.wang@example.com",
    phone: "+65 9000 0001",
    location: "",
    links: [],
  };
  resume.summary =
    "专注电商新用户增长和首单转化：策划 12 场拉新活动，新增注册用户 18 万；首单转化率从 6.2% 提升到 9.1%；流失用户 30 天召回率提升 35%。每周用 SQL 做数据复盘，做过 A/B 测试，参与过东南亚站点上线运营，英语可作为工作语言。";
  resume.experience = [
    {
      id: "e1",
      company: "青禾生活",
      title: "高级用户运营",
      location: "",
      start: "2021.07",
      end: "至今",
      source: "高级用户运营 · 青禾生活（电商平台）· 2021.07 – 至今",
      bullets: [
        {
          text: "优化新人首单流程，与设计协作改版落地页，首单转化率从 6.2% 提升到 9.1%。",
          source: "优化新人首单流程，和设计一起改版落地页，首单转化率从 6.2% 提升到 9.1%。",
        },
        { text: "策划 12 场新用户拉新活动，新增注册用户 18 万。", source: "负责新用户拉新活动，策划了 12 场活动，新增注册用户 18 万。" },
        { text: "搭建流失用户的短信和推送召回策略，30 天召回率提升 35%。", source: "搭建流失用户的短信和推送召回策略，30 天召回率提升 35%。" },
        { text: "每周用 SQL 和数据看板复盘，向产品提出 20 多条改进建议。", source: "每周用 SQL 和数据看板做复盘，给产品提了 20 多条改进建议。" },
      ],
    },
    {
      id: "e2",
      company: "北岸科技",
      title: "运营助理",
      location: "",
      start: "2019.07",
      end: "2021.06",
      source: "运营助理 · 北岸科技 · 2019.07 – 2021.06",
      bullets: [
        { text: "参与东南亚站点上线运营，负责英文活动页的文案和排期。", source: "参与东南亚站点的上线运营，负责英文活动页的文案和排期。" },
        { text: "完成 3 次 A/B 测试，验证优惠券面额对下单的影响。", source: "做过 3 次 A/B 测试，测试优惠券面额对下单的影响。" },
      ],
    },
  ];
  resume.education = [
    {
      id: "d1",
      school: "示例财经大学",
      degree: "市场营销 管理学学士",
      start: "2015",
      end: "2019",
      details: [],
      source: "市场营销 管理学学士 · 示例财经大学 · 2015 – 2019",
    },
  ];
  resume.skills = [
    { id: "s1", name: "数据分析", items: ["SQL", "Excel", "数据看板"] },
    { id: "s2", name: "实验", items: ["A/B 测试"] },
    { id: "s3", name: "设计协作", items: ["Figma"] },
  ];
  resume.languages = ["英语（工作语言）", "普通话（母语）"];
  resume.order = ["summary", "experience", "education", "skills", "languages"];
  return {
    resume,
    changes: [
      { where: "求职意向", what: "改成当前职位加电商用户增长方向。" },
      { where: "自我评价", what: "改写为个人简介，换成和这个岗位相关的成果。" },
      { where: "青禾生活", what: '按成果重新排序，首单转化放在第一条；"拉新""召回"用了职位描述的说法。' },
      { where: "北岸科技", what: "突出海外站点（东南亚）和 A/B 测试经验。" },
      { where: "技能", what: "按类别分组。" },
    ],
    notIncluded: [
      { source: "王小雨 · 求职意向：运营" },
      { source: "xiaoyu.wang@example.com · +65 9000 0001" },
      { source: "工作认真负责，学习能力强，有团队精神，性格开朗。" },
      { source: "负责公司公众号日常更新。" },
      { source: "组织部门年会。" },
      { source: "整理用户反馈，每月输出反馈报告。" },
      { source: "技能：SQL、Excel、A/B 测试、数据看板、Figma、剪映" },
      { source: "语言：英语（工作语言）、普通话（母语）" },
    ],
  };
}

function match1(): MatchOutput {
  const E = {
    years: "Backend engineer with 9 years of experience in fintech",
    settle: "Redesigned the settlement service; end-of-day batch time went from 4 hours to 35 minutes.",
    kafka: "Moved 14 services from a monolith to Kafka events with zero downtime.",
    tests: "Introduced contract tests and canary releases; production incidents fell 40% year on year.",
    mentor: "Mentored 5 engineers; two were promoted to senior.",
  };
  const J = {
    years: "6+ years building backend services in Java or Kotlin",
    pay: "Experience with payment, settlement or ledger systems",
    kafka: "Event-driven architecture with Kafka",
    tests: "testing strategy, safe releases",
    obs: "observability",
    mentor: "Mentoring other engineers",
  };
  return {
    requirements: [
      { jdQuote: J.years, status: "evidence", evidenceQuote: E.years, note: "Nine years in fintech backend work; the skills line lists Java and Kotlin." },
      { jdQuote: J.pay, status: "evidence", evidenceQuote: E.settle, note: "You redesigned a settlement service. Ledgers are not mentioned." },
      { jdQuote: J.kafka, status: "evidence", evidenceQuote: E.kafka, note: "A Kafka migration of 14 services with zero downtime." },
      { jdQuote: J.tests, status: "partial", evidenceQuote: E.tests, note: "Contract tests and canary releases are there; an overall testing strategy is not described." },
      { jdQuote: J.obs, status: "missing", note: "Monitoring, tracing and alerting do not appear in the resume." },
      { jdQuote: J.mentor, status: "evidence", evidenceQuote: E.mentor, note: "Five engineers mentored, two promoted." },
    ],
    strengths: [
      { jdQuote: J.pay, status: "evidence", evidenceQuote: E.settle, note: "Direct settlement experience with a measured result.", howToTell: "Tell the settlement redesign as a story: the problem, what you changed, 4 hours down to 35 minutes." },
      { jdQuote: J.kafka, status: "evidence", evidenceQuote: E.kafka, note: "A zero-downtime move to events.", howToTell: "Explain how you kept the services running during the migration." },
      { jdQuote: J.mentor, status: "evidence", evidenceQuote: E.mentor, note: "Mentoring with a visible outcome.", howToTell: "Give one example of how you helped an engineer reach senior." },
    ],
    gaps: [
      { jdQuote: J.obs, howToAddress: "Say plainly that observability is not on your resume. If you have used dashboards or alerts at work, add it to the resume; if not, describe how you would learn the team's tools." },
      { jdQuote: J.tests, howToAddress: "Describe how contract tests and canary releases fit together, and what you would add for a testing strategy." },
    ],
    interviewQuestions: [
      { question: "Tell us about the settlement redesign.", starPoints: ["Situation: the end-of-day batch took 4 hours.", "Action: what you changed in the service.", "Result: 35 minutes."] },
      { question: "How did you move 14 services to Kafka events without downtime?", starPoints: ["Situation: a monolith with 14 services to move.", "Action: the order and the checks you used.", "Result: zero downtime."] },
      { question: "How do canary releases and contract tests reduce incidents?", starPoints: ["Situation: production incidents were frequent.", "Action: contract tests and canary releases.", "Result: incidents fell 40%."] },
      { question: "How would you handle observability on a new payments service?", starPoints: ["Situation: a new service with no dashboards.", "Action: what you would measure first.", "Result: how you would know it is healthy."] },
      { question: "Describe how you mentor an engineer.", starPoints: ["Situation: a junior engineer on your team.", "Action: how you gave feedback.", "Result: the promotion."] },
    ],
    questionsToAsk: ["How does the payments platform team decide what to build next?", "What does on-call look like for the services you would own?"],
  };
}

function match2(): MatchOutput {
  const E = {
    first: "优化新人首单流程，和设计一起改版落地页，首单转化率从 6.2% 提升到 9.1%。",
    recall: "搭建流失用户的短信和推送召回策略，30 天召回率提升 35%。",
    sql: "每周用 SQL 和数据看板做复盘，给产品提了 20 多条改进建议。",
    ab: "做过 3 次 A/B 测试，测试优惠券面额对下单的影响。",
    sea: "参与东南亚站点的上线运营，负责英文活动页的文案和排期。",
  };
  const J = {
    xb: "跨境电商",
    first: "负责新用户增长和首单转化",
    recall: "策划拉新和召回活动，并做复盘",
    sql: "用数据分析定位转化问题，会用 SQL",
    ab: "有 A/B 测试经验",
    sea: "有跨境或海外市场经验优先",
  };
  return {
    requirements: [
      { jdQuote: J.xb, status: "missing", note: "原简历没有写在跨境电商平台工作的经历。" },
      { jdQuote: J.first, status: "evidence", evidenceQuote: E.first, note: "首单转化率从 6.2% 提升到 9.1%，是直接的成果。" },
      { jdQuote: J.recall, status: "evidence", evidenceQuote: E.recall, note: "有召回策略和 30 天召回率的结果。" },
      { jdQuote: J.sql, status: "evidence", evidenceQuote: E.sql, note: "每周用 SQL 做复盘，并给产品提了建议。" },
      { jdQuote: J.ab, status: "evidence", evidenceQuote: E.ab, note: "做过 3 次优惠券面额的 A/B 测试。" },
      { jdQuote: J.sea, status: "partial", evidenceQuote: E.sea, note: "有东南亚站点的上线运营，但主要是文案和排期。" },
    ],
    strengths: [
      { jdQuote: J.first, status: "evidence", evidenceQuote: E.first, note: "首单转化是这个岗位的核心指标。", howToTell: "先讲改版前的问题，再讲你和设计怎么改，最后讲 6.2% 到 9.1%。" },
      { jdQuote: J.recall, status: "evidence", evidenceQuote: E.recall, note: "拉新之外还做过召回。", howToTell: "说明短信和推送各自负责什么，以及怎么看 30 天召回率。" },
      { jdQuote: J.sql, status: "evidence", evidenceQuote: E.sql, note: "数据复盘成了固定动作。", howToTell: "举一条你提给产品的改进建议，以及后来的结果。" },
    ],
    gaps: [
      { jdQuote: J.xb, howToAddress: "如实说明没有在跨境电商平台工作过；把东南亚站点的运营经历讲具体，并说明你会怎样补上跨境的环节。" },
      { jdQuote: J.sea, howToAddress: "说清你在东南亚站点负责的部分（英文活动页文案和排期），不要夸大成整个站点的增长。" },
    ],
    interviewQuestions: [
      { question: "介绍一下你把首单转化率从 6.2% 提升到 9.1% 的过程。", starPoints: ["情境：新人首单流程转化偏低。", "行动：和设计一起改版落地页。", "结果：首单转化率提升到 9.1%。"] },
      { question: "你的召回策略是怎么设计的？", starPoints: ["情境：流失用户越来越多。", "行动：搭建短信和推送召回。", "结果：30 天召回率提升 35%。"] },
      { question: "讲讲你做过的 A/B 测试。", starPoints: ["情境：要确定优惠券面额。", "行动：设计 3 次测试。", "结果：看对下单的影响。"] },
      { question: "你怎么用 SQL 定位转化问题？", starPoints: ["情境：每周复盘。", "行动：用 SQL 和数据看板拆解。", "结果：给产品提出 20 多条建议。"] },
      { question: "没有跨境电商经验，你打算怎么上手？", starPoints: ["情境：新岗位面向海外市场。", "行动：借助东南亚站点的经验。", "结果：说明学习计划。"] },
    ],
    questionsToAsk: ["这个岗位第一个季度最重要的增长目标是什么？", "团队现在怎么做 A/B 测试和复盘？"],
  };
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: "backend-en",
    label: "英文 · 后端工程师 / English · Backend engineer",
    original: original1,
    jd: jd1,
    keyPhrases: ["Java", "Kotlin", "payment", "settlement", "Kafka", "idempotent", "reliability", "mentoring", "AWS", "Kubernetes"],
    mode: "balanced",
    lang: "en",
    output: output1(),
    match: match1(),
  },
  {
    id: "growth-zh",
    label: "中文 · 增长运营 / Chinese · Growth operations",
    original: original2,
    jd: jd2,
    keyPhrases: ["用户增长", "首单转化", "拉新", "召回", "A/B 测试", "SQL", "跨境", "英语"],
    mode: "results-first",
    lang: "zh",
    output: output2(),
    match: match2(),
  },
];

/** The case whose two texts the user has not changed, or null. */
export function matchingCase(original: string, jd: string): SampleCase | null {
  return SAMPLE_CASES.find((c) => c.original === original && c.jd === jd) ?? null;
}
