---
name: exam-prep-workbench
description: >-
  Use when building or upgrading an offline local HTML final-exam review workbench,
  interactive study dashboard, or practice/mock-exam web app from university course
  materials (Chaoxing/学习通 banks, iTEST, textbook PDFs, lecture notes, past papers)
  across CS, STEM/math, language, or humanities/theory courses. Triggers on 期末复习网页,
  离线刷题 HTML, 交互复习工作台, 学习通题库整理, 考前冲刺站.
---

# Exam Prep Workbench（多学科纯离线 HTML 期末复习工作台）

把零散的高校课程资料（学习通/iTEST 题库、教材 PDF、PPT 提纲、期中错题、真题卷）转化为**双击即开、纯离线、高信息密度、按学科定制交互**的本地 HTML 期末冲刺工作台。

---

## 硬性不变量（所有学科必须同时满足）

1. **零 CORS 纯离线直开（`file://` Safe）**：
   - 使用经典 `<script src="...">` 按依赖顺序挂载统一全局命名空间（如 `window.EXAM_APP`）。
   - 禁止 `<script type="module">`、禁止 `fetch()` 读取本地文件、禁止任何 `http(s)://` 外链 CDN（字体/图标/公式库必须原生实现或本地化至 `vendor/`）。
2. **统一 GitHub Primer 视觉与掌握度热力图**：
   - 复用 `assets/templates/github.css`，提供亮色/暗色双主题切换与高信息密度卡片层级。
   - 总览页必须配备**章节/模块 × 题型（或考点）绿格子掌握度热力图**，点击任意格子直接跳转并筛好对应范围开刷；底部或侧栏提供 `localStorage` 自动保存 + JSON 导入/导出备份。
3. **先压缩分层，再进题库（拒绝生搬全库）**：
   - 面对数百道重复或基础题时，必须在数据层做**去重母题标定（`isCore`）**、**三层分流（`tier: 1|2|3`）**或**按卷面分值性价比排序（Score-ROI）**，默认优先推高价值核心题，同时允许一键切换全库。
4. **破除“全选 A”与双轨勘误判分**：
   - 所有单选题默认启用 Fisher-Yates 洗牌（`pinLast: true` 保护“以上都对/均不正确”固定尾项）。
   - 对学习通/学校原题库中的错题或争议题，严禁静默覆盖原答案；必须标注 `errataLevel: "error" | "dispute"`、`rawAnswerIndex`、`errata`，并在顶栏提供全局**判分口径切换（严谨兼容 vs 严格按原题库）**；填空题提供宽松归一化 + 人工改判按钮。
5. **交付前必须跑通无头自动化验证**：
   - 必须通过 `node scripts/verify_workbench.mjs <目标目录>`（从本 skill 目录执行）并编写面向该课程核心引擎/数据完整性的 `node:test` 测试；编程类代码题必须经真实编译器/解释器实跑核验输出。

---

## 学科路由表（按课程类型按需读取对应蓝图）

先阅读通用架构与数据契约 [`references/architecture.md`](references/architecture.md)，再根据课程所属主类型读取对应学科蓝图（跨学科课程可组合两个蓝图）：

| 学科原型 | 适用典型课程 | 必读蓝图 | 核心专属交互 |
| :--- | :--- | :--- | :--- |
| **编程与计算机系统 (`cs`)** | C/C++/Java/Python、数据结构、计组、操作系统、计网 | [`references/archetype-cs.md`](references/archetype-cs.md) | 语法高亮 + 内存/栈帧/宏/位运算/调度交互沙盒 + 上机题分步精析 + 编译器实跑校验 |
| **数理公式与理工推导 (`stem`)** | 概率论、高数、线代、离散数学、大学物理、电路 | [`references/archetype-stem.md`](references/archetype-stem.md) | 离线 KaTeX + Canvas/SVG 参数滑块实验 + 400→100 母题去重 + 计算例题防剧透与自添例题 |
| **语言与读写背诵 (`language`)** | 学术英语、大学英语、四六级、考研英语、日语/二外 | [`references/archetype-language.md`](references/archetype-language.md) | 词形陷阱强训 + 阅读卡片/乱序双模式 + 翻译逐段遮罩与词块抽背 + 范文高亮/挖空默写 |
| **概念记忆与通识理论 (`humanities`)** | 马原/毛概/近代史、法学、医学/生物、艺术史、专业理论 | [`references/archetype-humanities.md`](references/archetype-humanities.md) | `{{cloze}}` 提纲遮罩 + 时间轴与排序快刷 + 易混概念对比矩阵 + 论述题得分点勾选自评 |

---

## 执行工作流（6 步闭环）

1. **摸排考纲与资料盘点**：明确试卷分值构成、考试剩余天数、原始资料位置（学习通导出/PDF/图片/错题集）及学生当前薄弱点。*完成标准：列出分值权重表与本课程归属的学科原型。*
2. **数据清洗、分层与勘误审计**：原始素材保留在 `raw/`；用可复现脚本（`scripts/build_data.*`）生成干净的 `data/*.js`。完成去重母题/Tier 分层、OCR 错字清洗、勘误双轨标注；编程题先跑编译器验证结果。*完成标准：`raw/` 与 `data/*.js` 分离，每道争议题均有 `errataLevel` 与 `errata`。*
3. **复用底座模板搭建目录**：从本 skill 的 `assets/templates/` 复制并按课程定制：
   - `github.css` → `styles/github.css`
   - `store.js` → `js/store.js`（替换独立 `storageKey`）
   - `practice.js` → `js/practice.js`
   - `math.js` → `js/math.js`（仅 `stem` 或含公式课程需要，配合本地 `vendor/katex/`）
   *完成标准：`index.html` 完整声明样式与 `<script>` 依赖顺序，无外链、无 `type="module"`。*
4. **实现总览热力图、冲刺路线与学科专属交互**：按所选 `references/archetype-*.md` 落地学科交互实验室/遮罩抽背/防剧透例题/1:1 模拟考与键盘快捷键（`1-4`、`T/F`、`Enter`、`S`）。*完成标准：所有 Tab 可切换、热力图可点击直达筛选后的刷题页。*
5. **运行双层自动化验证**：
   - 运行通用审计脚本：`node "<skill-dir>/scripts/verify_workbench.mjs" "<目标项目目录>"`（若要求零 Emoji 加 `--no-emoji`）。
   - 为课程编写并运行 `tests/app.test.mjs`（`node --test` 在 `vm` 沙盒中验证题量、洗牌映射、双轨勘误、模考组卷总分与持久化导入导出）。
   *完成标准：两条命令均退出码 0，0 ERROR。*
6. **交付清晰使用说明**：给出 `index.html` 本地双击路径、冲刺优先级路线、以及考前手动追加自定义例题或改错题的方法。

---

## 常见偷懒借口与红线对照表

| 常见偷懒想法 | 为什么会翻车 | 正确做法 |
| :--- | :--- | :--- |
| “原题库 300 题直接全塞进刷题页就行” | 考前时间紧，大量重复基础题会消耗耐心 | 必须做 `isCore` 母题去重或 `Tier 1/2/3` 分流，默认先推精华/陷阱层 |
| “原题库第 5 题明显标错了，直接帮他改对吧” | 机考原题库有时按原错误答案判分，静默修改会害用户丢分 | 保留 `rawAnswerIndex` + `answerIndex` + `errata`，提供顶栏判分口径切换 |
| “这道 C 语言宏展开/指针题我心算一下就行” | 复杂嵌套宏、未定义求值顺序、八进制极易心算翻车 | 写小脚本用 `gcc` / `python3` 实跑核验后再写入 `data/*.js` |
| “用 CDN 引 KaTeX 或 Google Fonts 省事” | 宿舍/教室/考场外断网直接白屏或裸露 LaTeX 源码 | 全部本地化到 `vendor/katex/` 并保留 `math.js` Unicode 降级 |
| “写完代码肉眼看一遍没问题，不用跑测试” | JSON 漏逗号、选项索引越界、配图路径拼错极难肉眼发现 | 必须执行 `verify_workbench.mjs` + `node --test` 拿到真实通过输出 |
