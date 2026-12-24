# Exam Prep Workbench Skill

把高校期末复习资料（学习通/iTEST 题库、教材 PDF、PPT 提纲、期中错题、真题卷）一键转化为**纯离线、双击即开、按学科定制交互**的本地 HTML 期末复习工作台的 Agent Skill。

> Turn scattered university exam materials into zero-CORS, pure-offline, GitHub-Primer-styled interactive HTML study workbenches across CS, STEM/Math, Language, and Humanities/Theory courses.

- **License**: [MIT + NO CLAUDE License (MITNC-1.0)](./LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`)
- **Runtime**: 100% 静态 HTML + 原生 JS/CSS，`file://` 协议双击直开，零外链 CDN、零构建工具、断网可用
- **Compatibility**: 支持 Antigravity、Gemini CLI、Codex 及遵循 [Agent Skills 规范](https://agentskills.io/specification) 的通用 AI 编程助手

---

## 为什么做这个 Skill？

直接让 AI “帮我做个 HTML 复习网页”通常会出现五大顽疾：
1. **双击白屏**：用 `<script type="module">` 或 `fetch('./data.json')` 触发 `file://` CORS 拦截，或依赖外网 CDN 导致断网失效。
2. **机械搬运题库**：把 300~500 道重复基础题原样塞进刷题页，考前根本刷不完。
3. **刷成“全选 A 肌肉记忆”**：学习通/学校导出题库常未打乱选项，且混有少量答案标错或争议题。
4. **缺少学科专属交互**：编程课没有内存/状态沙盒、数理课没有参数实验与离线公式、语言课没有遮罩与防字母背诵、文史课没有时间轴与易混对比。
5. **不做验证直接交付**：数据缺逗号、选项下标越界、代码题心算出错、配图断链，刷到考前才发现翻车。

本 Skill 沉淀自三门真实大学期末实战项目（C 语言、概率论与数理统计、学术英语），并补齐通识理论/文史政法学科原型，内置可复用 CSS/JS 骨架与无头自动化审计脚本。

---

## 四大学科原型分类

| 学科原型 | 适用典型课程 | 专属交互与数据机制 | 蓝图文档 |
| :--- | :--- | :--- | :--- |
| **编程与计算机系统 (`cs`)** | C/C++/Java/Python、数据结构、计组、操作系统、计网 | Tier 1/2/3 分层瘦身、语法高亮、指针/宏/位运算/缓冲区/调度交互沙盒、程序题防剧透精析、编译器实跑核验 | [`archetype-cs.md`](skills/exam-prep-workbench/references/archetype-cs.md) |
| **数理公式与理工推导 (`stem`)** | 概率论、高数、线代、离散数学、大学物理、电路 | 离线 KaTeX + Unicode 降级、`core_ids` 母题去重切换、Canvas/SVG 参数滑块实验、计算例题防剧透与自添例题 | [`archetype-stem.md`](skills/exam-prep-workbench/references/archetype-stem.md) |
| **语言与读写背诵 (`language`)** | 学术英语、大学英语、四六级、考研英语、二外 | 分值 ROI 冲刺排序、词形陷阱拼写强训（禁自动补全）、阅读卡片/乱序测验双模式、翻译遮罩与词块抽背、范文高亮/挖空默写 | [`archetype-language.md`](skills/exam-prep-workbench/references/archetype-language.md) |
| **概念记忆与通识理论 (`humanities`)** | 马原/毛概/近代史、法学、医学/生物、艺术史、专业理论 | `{{cloze}}` 提纲主动遮罩、竖向时间轴与时序快刷、易混概念对比矩阵与找茬对决、多选题与论述得分点勾选自评 | [`archetype-humanities.md`](skills/exam-prep-workbench/references/archetype-humanities.md) |

---

## 仓库目录结构

```text
exam-prep-workbench/
├── LICENSE                                  # MITNC-1.0 (MIT + No Claude)
├── README.md
├── skills/
│   └── exam-prep-workbench/
│       ├── SKILL.md                         # 核心路由、硬性不变量与 6 步工作流
│       ├── references/
│       │   ├── architecture.md              # 零 CORS 架构、数据 Schema、双轨勘误、热力图与模考契约
│       │   ├── archetype-cs.md              # 编程与计算机系统类蓝图
│       │   ├── archetype-stem.md            # 数理公式与理工推导类蓝图
│       │   ├── archetype-language.md        # 语言与读写背诵类蓝图
│       │   └── archetype-humanities.md      # 概念记忆与通识理论类蓝图
│       ├── assets/
│       │   └── templates/
│       │       ├── github.css               # GitHub Primer 亮/暗色双主题 + 热力图/刷题/遮罩/时间轴/模考样式
│       │       ├── store.js                 # localStorage 状态管理 + 热力图统计 + JSON 导入导出
│       │       ├── practice.js              # Fisher-Yates 洗牌(含 pinLast) + 双轨勘误 + 宽松填空 + 快捷键
│       │       └── math.js                  # 离线 KaTeX 封装 + Unicode 降级 + 数值/分数/公式比对器
│       └── scripts/
│           └── verify_workbench.mjs         # 零 CORS / 零 CDN / 断链 / 语法 / 题库完整性一键审计脚本
└── tests/
    └── templates.test.mjs                   # 仓库模板与审计脚本的 node:test 自动化测试
```

---

## 安装与使用

### 方式 1：Antigravity（桌面端 / CLI）全局安装

将 `skills/exam-prep-workbench` 复制到你的全局 skills 目录即可自动发现：

- **Windows (PowerShell)**：
  ```powershell
  Copy-Item -Recurse -Force ".\skills\exam-prep-workbench" "$HOME\.gemini\config\skills\exam-prep-workbench"
  ```
- **macOS / Linux**：
  ```bash
  mkdir -p ~/.gemini/config/skills
  cp -R ./skills/exam-prep-workbench ~/.gemini/config/skills/exam-prep-workbench
  ```

### 方式 2：通用 Agent Skills 目录（Codex / Gemini CLI / Copilot CLI）

```bash
mkdir -p ~/.agents/skills
cp -R ./skills/exam-prep-workbench ~/.agents/skills/exam-prep-workbench
```

### 使用示例（直接向 Agent 提问）

- “帮我用 `exam-prep-workbench` 给这份学习通导出的《操作系统》180 题题库和 4 道 PV 同步大题做一个纯离线 HTML 期末复习工作台。”
- “下周考《高等数学》，手头有 400 道题和老师划的 12 道计算例题，帮我做一个带去重母题和公式实验的离线复习网页。”
- “这是《中国近现代史纲要》的复习提纲和 30 组易混会议条约，帮我做个带遮罩抽背、时间轴和对比矩阵的离线刷题站。”

---

## 通用审计脚本与本地测试

对任意生成的离线复习站执行一键体检（需 Node.js >= 18）：

```bash
node skills/exam-prep-workbench/scripts/verify_workbench.mjs path/to/your-review-site --no-emoji
```

运行本仓库自身的模板与审计脚本单元测试：

```bash
node --test tests/templates.test.mjs
```

---

## License

本项目采用 **MIT + NO CLAUDE License (MITNC-1.0)** 协议发布，详情见 [LICENSE](./LICENSE)。

- 个人开发者、高校学生、开源社区、科研机构及其他非受限方均享有标准 MIT 许可下的自由使用、修改、分发权限。
- 依据 Section 2（NO CLAUDE EXCLUSION），明确保留针对 Anthropic, PBC 及其关联产品/模型/爬虫（含 Claude、Claude Code、ClaudeBot 等）的全部权利。
