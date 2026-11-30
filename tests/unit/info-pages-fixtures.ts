// Fixtures copied from issue resume-sg#5 (brief v4 appendices A and B). Synthetic, no personal data.
export interface Qa { zhQ: string; zhA: string; enQ: string; enA: string }

// resume-sg#31 criterion 7: the one sentence added to the Privacy page and to the FAQ answer "Do you store my resume?".
export const SESSION_ZH = "为了防止刷新丢失，你的输入和结果会保存在这个标签页里，超过 2 小时自动清除；浏览器的\"重新打开关闭的标签页\"或\"恢复上次会话\"可能会把它们找回来，在公用电脑上用完请点\"清除全部\"。";
export const SESSION_EN = "So that a refresh loses nothing, your input and result are kept in this browser tab and cleared automatically after 2 hours; the browser's \"Reopen closed tab\" or \"Restore previous session\" may bring them back, so on a shared computer click Clear all when you are done.";

export const FAQ: Qa[] = [
  { zhQ: "JD2CV 真的免费吗？", enQ: "Is JD2CV really free?",
    zhA: "是。没有付费功能、没有广告、无需注册。AI 生成使用你自己的 Anthropic API key，费用由 Anthropic 按你的实际用量收取，我们不收任何钱。",
    enA: "Yes. No paid features, no ads, no sign-up. AI generation uses your own Anthropic API key, and Anthropic bills you for what you use. We charge nothing." },
  { zhQ: "为什么要用我自己的 API key？", enQ: "Why do I need my own API key?",
    zhA: "JD2CV 没有服务器，你的浏览器直接把请求发给 Anthropic，所以需要你自己的 key。这样你的简历不经过我们，费用也完全由你掌控。",
    enA: "JD2CV has no server. Your browser talks to Anthropic directly, so it needs your key. Your resume never passes through us, and you control the cost." },
  { zhQ: "怎么获取 Anthropic API key？", enQ: "How do I get an Anthropic API key?",
    zhA: "在 Claude 控制台（platform.claude.com，原 Anthropic Console）注册，购买预付额度，再创建 API key。建议为 JD2CV 单独建一个 key，并设置用量上限。",
    enA: "Sign up at the Claude Console (platform.claude.com, formerly the Anthropic Console), buy prepaid credits, then create an API key. We suggest a separate key for JD2CV with a spending limit." },
  { zhQ: "生成一次要花多少钱？", enQ: "How much does one generation cost?",
    zhA: "取决于你选择的模型和简历长度，按 Anthropic 官方价格计费。每次的用量都可以在 Anthropic 控制台查看。",
    enA: "It depends on the model and the length of your resume, at Anthropic's published prices. You can see the usage of every request in the Anthropic Console." },
  { zhQ: "我的 API key 安全吗？", enQ: "Is my API key safe?",
    zhA: "默认只保存在当前页面的内存里，关闭页面就消失。只有你勾选\"在这台设备上记住\"时，才会保存在这个浏览器里。key 只发送给 Anthropic，网站不加载任何第三方脚本。",
    enA: "By default it lives only in this page's memory and is gone when you close the page. It is kept in this browser only if you tick \"Remember on this device\". It is sent only to Anthropic, and the site loads no third-party scripts." },
  // resume-sg#54: FAQ 6 and FAQ 17 below keep only the fragments that must stay; the rest is checked by data-controls.test.tsx.
  { zhQ: "你们会存储我的简历吗？", enQ: "Do you store my resume?",
    zhA: "不会。我们没有服务器，也没有数据库。你点 AI 生成时，简历和职位描述会发给 Anthropic 处理，适用 Anthropic 的隐私政策。",
    enA: "No. We have no server and no database. When you click an AI action, your resume and the job description are sent to Anthropic, under Anthropic's privacy policy." },
  { zhQ: "AI 会编造经历吗？", enQ: "Will the AI make things up?",
    zhA: "我们要求 AI 只改写、调整顺序、合并和翻译你写过的内容，不能新增公司、职位、日期、学历、证书、数字或技能。生成之后，程序会把日期、数字、联系方式和每一句的出处与原简历核对，对不上的都会列出来。它不评判句子的写法；输出换了语言时，会请你自己对照原文核对职位、学历和名称。",
    enA: "We instruct the AI to only rephrase, reorder, merge and translate what you wrote, and never to add employers, titles, dates, degrees, certificates, numbers or skills. After generation, the app checks dates, numbers, contact details and the source of every line against your original, and lists anything it cannot match. It does not judge how a sentence is worded, and when the output is in another language it asks you to compare titles, degrees and names yourself." },
  { zhQ: "为什么有些内容没出现在定制版里？", enQ: "Why is some of my content missing from the tailored version?",
    zhA: "为了控制在 1 到 2 页，相关度较低的要点会放进\"本版未放入\"清单。所有公司、职位、学校和日期都会保留。清单里的内容点一下就能加回来，不会有任何信息悄悄消失。",
    enA: "To keep your resume to one or two pages, less relevant bullet points go into the \"Not in this version\" list. Every employer, title, school and date stays. One click puts anything back; nothing disappears silently." },
  { zhQ: "简历会有几页？", enQ: "How long will my resume be?",
    zhA: "1 到 2 页。内容放得下时做成 1 页，最多不超过 2 页。预览会实时显示页数。",
    enA: "One or two pages: one page when your content fits, never more than two. The preview shows the page count as you go." },
  { zhQ: "支持哪些语言？", enQ: "Which languages are supported?",
    zhA: "网站支持中文和英文。原始简历可以用中文或英文写，定制版可以选择生成中文或英文。",
    enA: "The site is in Chinese and English. You can write your resume in either language and choose Chinese or English for the tailored version." },
  { zhQ: "可以导出哪些格式？", enQ: "What can I export?",
    zhA: "PDF 和 Markdown。点「保存为 PDF」会打开浏览器的打印窗口，在里面把目标选成「另存为 PDF」，再点「保存」；Markdown 会直接下载为 .md 文件。",
    enA: "PDF and Markdown. For PDF, your browser's print window opens first: set the destination to \"Save as PDF\", then click Save. Markdown downloads as a .md file." },
  { zhQ: "可以上传 PDF 或 Word 简历吗？", enQ: "Can I upload a PDF or Word resume?",
    zhA: "暂时还不能。你可以把原简历的文字粘贴进来，AI 会帮你整理成结构化的简历，同样遵守\"不添加、不遗漏\"的规则；也可以逐项手动填写。",
    enA: "Not yet. Paste the text of your resume and the AI organises it into a structured resume, following the same no-additions, no-omissions rules. You can also fill in the form yourself." },
  { zhQ: "支持 OpenAI（ChatGPT）的 key 吗？", enQ: "Do you support OpenAI (ChatGPT) keys?",
    zhA: "暂时不支持。OpenAI 的 API 目前无法从浏览器直接稳定调用，而我们不想用自己的服务器转发你的 key 和简历。之后会评估其他能从浏览器直接调用的服务。",
    enA: "Not yet. OpenAI's API cannot currently be called reliably from a browser, and we do not want to pass your key and resume through a server of ours. We will look at other providers that work directly from the browser." },
  { zhQ: "为什么提醒我删掉照片、年龄等信息？", enQ: "Why does it suggest removing my photo, age and similar details?",
    zhA: "许多雇主，尤其是遵循公平招聘指引的雇主，筛选简历时并不需要照片、年龄或出生日期、证件号、婚姻状况、宗教等信息。这只是提醒，删不删由你决定。",
    enA: "Many employers, especially those that follow fair-hiring guidelines, do not need your photo, age or date of birth, ID number, marital status or religion to screen your resume. It is only a suggestion; you decide." },
  { zhQ: "模板可以随便用吗？", enQ: "Can I use the templates freely?",
    zhA: "可以。模板都是 JD2CV 的原创设计，你用它们生成的简历完全属于你。",
    enA: "Yes. The templates are original JD2CV designs, and the resumes you make with them are yours." },
  { zhQ: "网站会统计或追踪我吗？", enQ: "Does the site track me?",
    zhA: "不会。没有统计工具，没有广告，我们也不设置任何 Cookie。",
    enA: "No. No analytics, no ads, and we set no cookies." },
  { zhQ: "怎么删除我留下的所有数据？", enQ: "How do I delete everything?",
    zhA: "删除我的所有数据",
    enA: "Delete all my data" },
  { zhQ: "遇到问题怎么联系你们？", enQ: "How do I report a problem?",
    zhA: "请到\"联系我们\"页面给我们发邮件。邮件里请不要附上你的 API key 或完整简历。",
    enA: "Email us from the Contact page. Please do not include your API key or your full resume." },
];

// resume-sg#102 (brief v12 section 1.2): the How it works texts, word for word. Synthetic, no personal data.
export interface HowText {
  h1: string;
  sub: string;
  steps: [string, string][];
  tag: string;
  noKey: string;
  noKeyLink: string;
  flow: { h2: string; you: string; youSub: string; ai: string; aiSub: string; none: string };
  facts: [string, string][];
  rolesH2: string;
  roles: [string, string, string][];
  cmp: { h2: string; lead: string; colThem: string; colUs: string; rows: [string, string, string][]; foot: string };
  close: string;
  start: string;
  example: string;
}

export const HOW: { zh: HowText; en: HowText } = {
  zh: {
    h1: "五步，得到一份对口的简历。",
    sub: "你只需要贴两段文字。改写交给 AI，核对交给代码，最后由你决定。",
    steps: [
      ["你的简历", "粘贴原简历全文，中文或英文都可以。AI 只会用这里写到的内容。"],
      ["职位描述", "把招聘页上的职责和要求整段复制过来，越完整越准。"],
      ["模板与方式", "选模板、输出语言和定制方式：均衡、突出成果或转行。生成之后也能换模板。"],
      ["生成", "填入你的 key，选模型，点生成。想隐藏的公司名、学校名可以写进名称表，发送前会换成代号。"],
      ["结果", "先看核对：标红的处理完才能导出。再看改动和未放入的内容，需要的一点就加回来，也可以直接编辑。最后导出 PDF 或 Markdown。"],
    ],
    tag: "需要 Anthropic key",
    noKey: "还没有 key？先看一个完整的例子：不调用 AI，也不花钱。",
    noKeyLink: "看个例子 ›",
    flow: {
      h2: "你的简历只在两处之间传递。",
      you: "你的浏览器",
      youSub: "输入、核对、排版都在这里完成",
      ai: "Anthropic",
      aiSub: "用你的 key，只在你点生成时",
      none: "JD2CV 没有后台服务器：不接收、也不保存你的简历和 key。",
    },
    facts: [
      ["key 只在内存里", "默认不保存，关闭页面就消失。"],
      ["标签页里保存 2 小时", "刷新不丢，2 小时后自动清除。"],
      ["名字先换成代号", "名称表里的名字，AI 看不到原文。"],
    ],
    rolesH2: "AI 改写，代码核对，你来决定。",
    roles: [
      ["AI", "只改写，不新增", "改写、调整顺序、合并、翻译，把职位描述的说法对应到你已有的经历。不新增公司、职位、日期、学历、数字或技能。"],
      ["代码", "逐条核对", "把日期、数字、联系方式和每一句的出处和原简历对照。对不上的标红或标黄，没有内容会悄悄消失。"],
      ["你", "最后拍板", "保留、删除、加回，或者直接编辑。红色项处理完，才能导出。"],
    ],
    cmp: {
      h2: "背后都是 Claude，JD2CV 多做了这几件事。",
      lead: "和把简历直接贴进 Claude 聊天相比：",
      colThem: "在 Claude 聊天里",
      colUs: "在 JD2CV 里",
      rows: [
        ["核对", "改写后的每一句，要你自己对照原文", "代码逐条核对日期、数字和出处，对不上的标出来"],
        ["删掉的内容", "要你自己发现", "列在\"未放入\"，一点就加回"],
        ["版面", "得到一段文字，还要自己排版", "直接排进模板，控制在 1–2 页，导出 PDF"],
        ["提示词", "自己写，自己调", "三种定制方式已经调好"],
        ["隐私", "名字原样发出", "名称表里的名字先换成代号"],
        ["费用", "用你的 Claude 账号（免费版或订阅）", "用你的 API key，按实际用量付给 Anthropic"],
      ],
      foot: "想讨论职业方向、开放式地改写，Claude 聊天更合适；要一份能直接投递、每一句都有出处的简历，用 JD2CV。",
    },
    close: "试一次，大约几分钟。",
    start: "开始定制",
    example: "看个例子 ›",
  },
  en: {
    h1: "Five steps to a resume that fits the job.",
    sub: "You paste two pieces of text. The AI rewrites, code checks, and you decide.",
    steps: [
      ["Your resume", "Paste the full text, in Chinese or English. The AI uses only what is written here."],
      ["Job description", "Copy the duties and requirements from the job ad. The more complete, the better the fit."],
      ["Template and style", "Pick a template, the output language and a style: Balanced, Results first or Career change. You can switch templates afterwards."],
      ["Generate", "Add your key, pick a model and generate. Company or school names you put in the name table are replaced with codes before sending."],
      ["Result", "Start with the checks: red items must be resolved before export. Review the changes and what was left out, add anything back with one click, or edit directly. Then export as PDF or Markdown."],
    ],
    tag: "Needs an Anthropic key",
    noKey: "No key yet? Walk through a full example. No AI call, no cost.",
    noKeyLink: "See an example ›",
    flow: {
      h2: "Your resume travels between two places only.",
      you: "Your browser",
      youSub: "Input, checks and layout all happen here",
      ai: "Anthropic",
      aiSub: "With your key, only when you generate",
      none: "JD2CV has no backend: it never receives or stores your resume or key.",
    },
    facts: [
      ["Key in memory only", "Not saved by default; gone when you close the page."],
      ["Kept in this tab for 2 hours", "Survives a refresh; cleared after 2 hours."],
      ["Names become codes", "The AI never sees the names in your name table."],
    ],
    rolesH2: "The AI rewrites. Code checks. You decide.",
    roles: [
      ["AI", "Rewrites, never adds", "Rewrites, reorders, merges and translates, and matches the job's wording to experience you already have. Adds no employers, titles, dates, degrees, numbers or skills."],
      ["Code", "Checks every line", "Compares dates, numbers, contact details and the source of every line with your original. Anything that does not match is flagged; nothing disappears silently."],
      ["You", "Have the final say", "Keep, remove, add back or edit. Red items must be resolved before export."],
    ],
    cmp: {
      h2: "Both use Claude. JD2CV does a few things more.",
      lead: "Compared with pasting your resume into Claude chat:",
      colThem: "In Claude chat",
      colUs: "In JD2CV",
      rows: [
        ["Checking", "You compare every line with your original yourself", "Code checks dates, numbers and the source of every line, and flags what does not match"],
        ["Left-out content", "You have to spot it yourself", "Listed under \"Not included\"; one click adds it back"],
        ["Layout", "You get text and lay it out yourself", "Laid out in a template, kept to 1–2 pages, exported as PDF"],
        ["Prompts", "You write and tune them", "Three styles, already tuned"],
        ["Privacy", "Names are sent as written", "Names in the name table are replaced with codes first"],
        ["Cost", "Your Claude account (free or paid plan)", "Your API key; you pay Anthropic for what you use"],
      ],
      foot: "For open-ended advice or career questions, Claude chat is the better tool. For a ready-to-send resume where every line has a source, use JD2CV.",
    },
    close: "Try it. It takes a few minutes.",
    start: "Start tailoring",
    example: "See an example ›",
  },
};
