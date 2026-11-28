// The two sample cases (brief v5.2, sample-cases.md): a base resume, a job description and the prepared result,
// in the fact-check format (every `source` is an exact substring of `original`). Synthetic people only.
import type { OutputLang, TailorMode } from "../ai/tailor.ts";
import type { SourcedResume, TailorOutput } from "../ai/types.ts";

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
  },
];

/** The case whose two texts the user has not changed, or null. */
export function matchingCase(original: string, jd: string): SampleCase | null {
  return SAMPLE_CASES.find((c) => c.original === original && c.jd === jd) ?? null;
}
