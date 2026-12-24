# 通用离线架构与数据契约 (`architecture.md`)

本文档定义所有学科复习工作台共享的底层目录结构、命名空间、核心数据 Schema、热力图契约与无头自动化测试规范。

---

## 1. 标准项目目录结构

```text
<course-final-prep>/
├── index.html                  # 主入口（双击即开，零构建）
├── raw/                        # 原始抓取资料、PDF、扫描图与导出文本（只读留档）
├── assets/                     # 题目/写作配图（相对路径引用，禁止外链）
├── vendor/                     # （按需）纯离线第三方静态库，如 vendor/katex/
├── styles/
│   ├── github.css              # 复用模板：GitHub Primer 浅/暗色双主题
│   └── labs.css                # （按需）学科交互实验室专属样式
├── data/                       # 纯明文 JS 数据文件（挂载到 window.<APP_NS>）
│   ├── modules.js              # 章节/模块定义与考纲配分元数据
│   ├── questions.js            # 题库数据（题量 >300 可拆 questions_part1.js / part2.js）
│   └── <domain>.js             # 学科专属数据（如 examples.js / coding.js / baguwen.js / writing.js）
├── js/
│   ├── math.js                 # （按需）离线 KaTeX 封装 + 数学宽松比对器
│   ├── store.js                # 复用模板：localStorage 持久化、热力图计算、JSON 导入导出
│   ├── practice.js             # 复用模板：洗牌、多维筛选、双轨勘误判分、快捷键
│   ├── exam.js                 # 1:1 考纲组卷、计时与主观题自评引擎
│   ├── labs.js                 # 学科专属交互实验室 / 遮罩与对比模块
│   └── app.js                  # 顶栏 Tab 路由、总览热力图与 DOM 渲染
├── scripts/
│   └── build_data.mjs          # 可复现构建脚本：raw/ -> data/*.js
└── tests/
    └── app.test.mjs            # node:test + vm 沙盒自动化验证
```

### `index.html` 脚本加载顺序契约

```html
<!-- 1. 可选离线公式库 -->
<script src="vendor/katex/katex.min.js"></script>
<script src="vendor/katex/contrib/auto-render.min.js"></script>
<!-- 2. 数据层（纯明文对象赋值，无 DOM 依赖） -->
<script src="data/modules.js"></script>
<script src="data/questions.js"></script>
<!-- 3. 纯逻辑与持久化引擎（可在 Node vm 中直接单测） -->
<script src="js/math.js"></script>
<script src="js/store.js"></script>
<script src="js/practice.js"></script>
<script src="js/exam.js"></script>
<!-- 4. 视图与交互层（检测 document 存在后才挂载 DOM） -->
<script src="js/labs.js"></script>
<script src="js/app.js"></script>
```

> 关键设计：`js/store.js`、`js/practice.js`、`js/exam.js`、`js/math.js` 必须保持 **DOM-Free**，这样 `tests/app.test.mjs` 和 `verify_workbench.mjs` 无需启动浏览器即可在 Node `vm` 中毫秒级回归测试。

---

## 2. 核心数据 Schema

### 2.1 模块/章节 (`MODULES`)

```js
window.EXAM_APP = window.EXAM_APP || {};
window.EXAM_APP.MODULES = [
  { id: 'ch1', name: '第1章 核心概念', shortName: '第1章', weight: 15, desc: '一句话考点范围' }
];
```

### 2.2 统一题目结构 (`QUESTIONS`)

```js
{
  id: 'ch1-mc-005',          // 全局唯一 ID（用于 localStorage 持久化与错题本索引）
  rawNo: 'Ch1-【5】',         // 原题库/试卷编号，方便对照原资料
  group: 'ch1',              // 对应 MODULES[].id（兼容 module / chapter 字段）
  type: 'mc',                // 'mc' | 'fill' | 'tf' | 'short'
  tier: 3,                   // 可选：1=基础送分, 2=核心增量, 3=高频陷阱
  isCore: true,              // 可选：是否入选“去重精华母题池”
  isHistoricalWrong: false,  // 可选：是否来自用户历史错题集（初始化时预置进错题本）
  stem: '题干文本，支持行内代码或 $LaTeX$ 公式',
  images: [],                // 可选：相对路径数组如 ['assets/q12.png']
  options: ['选项内容1', '选项内容2', '选项内容3', '以上都不对'], // 严禁自带 "A. " 前缀！
  pinLast: true,             // 可选：洗牌时固定最后一项（用于“以上都对/均不正确”）
  answerIndex: 2,            // 严谨正确答案下标（单选 0..n-1；判断 0=对, 1=错）
  rawAnswerIndex: 0,         // 若与原题库不同，保留原题库标答下标
  acceptedAnswers: [['0.5', '1/2']], // 填空题按空位拆分的二维等价答案数组
  rawAcceptedAnswers: null,  // 可选：填空题原题库误标答案
  displayAnswer: '1/2',      // 展示用标准答案
  useMath: true,             // 可选：填空启用数值/分数/希腊字母等价判定
  caseSensitive: false,      // 可选：代码关键字/标识符类填空启用大小写敏感
  rubric: [                  // 简答/论述题按得分点自评清单
    { point: '写出核心定义', score: 2 },
    { point: '结合案例说明原因', score: 3 }
  ],
  errataLevel: 'dispute',    // null | 'error'（明显录错） | 'dispute'（条件不严密/惯例争议）
  errata: '原题库标答为 A，但严格推导应为 C；若机考抽到原题需注意判分口径。',
  analysis: '简洁直击考点的解析与避坑口诀'
}
```

### 2.3 双轨勘误判分规则

| `errataLevel` | `compatible`（严谨兼容，默认） | `raw`（严格按原题库） | UI 展示 |
| :--- | :--- | :--- | :--- |
| `null` | 按 `answerIndex` 判分 | 按 `answerIndex` 判分 | 正常解析 |
| `"error"` | 按 `answerIndex`（严谨修正版）判分 | 按 `rawAnswerIndex` 判分 | 红色警示框标明原题库录错 |
| `"dispute"` | `answerIndex` 与 `rawAnswerIndex` 均判对 | 仅按 `rawAnswerIndex` 判分 | 黄色提示框展示双轨解释 |

---

## 3. 总览页与热力图设计规范

1. **顶部 4 张 KPI 卡片**：核心掌握数/覆盖率、待消灭错题数、笔记/例题攻克进度、全真模考最高分（或预估原题得分）。
2. **GitHub 绿格子热力图矩阵**：
   - 行 = 章节/模块（`MODULES`），列 = 题型（或考点类别）。
   - 色阶 5 档：`0`（未刷灰）、`1`（已刷起步浅绿）、`2`（掌握 ≥35%）、`3`（掌握 ≥65%）、`4`（掌握 ≥95% 通关深绿）。
   - 若存在母题去重，卡片标题栏提供 **`去重精华 (N题)` / `全库 (M题)`** 一键切换按钮。
   - 点击任意非空格子直接切换至刷题 Tab，并自动带入该格子的 `group`、`type` 与当前题池范围。
3. **冲刺路线图卡片**：按考试剩余天数或分值性价比列出 3~5 个阶段，每行带一个一键直达目标 Tab/模块的动作按钮。
4. **离线进度管理区**：提供「导出进度 JSON」「导入备份 JSON」「清空记录（二次确认）」，解决 `file://` 下换目录/换浏览器导致 `localStorage` 隔离的问题。

---

## 4. 全真模拟考引擎 (`js/exam.js`) 契约

- **1:1 对齐真实试卷配分**：按章节均衡轮询抽题（避免全部抽到前两章），单选题强制开启选项洗牌。
- **客观题自动判分 + 错题自动入库**：交卷瞬间结算客观题得分并将错题写入 `store.addWrong(id)`。
- **主观题踩点自评**：简答/计算/程序/论述题展开参考答案与得分点勾选清单，滑动或勾选后实时汇总 100 分总成绩并存入 `examHistory`。
- **倒计时与右侧题号导航卡**：剩余 10 分钟变红提醒；支持点击题号平滑定位，交卷前显示已答/未答状态，交卷后显示绿/红对错状态。

---

## 5. 无头自动化测试模板 (`tests/app.test.mjs`)

每个生成的复习站都应附带最小 `node:test` 测试文件（`node --test tests/app.test.mjs`）：
1. **数据完整性断言**：各模块题量、ID 唯一性、选项个数、答案下标越界检查、配图文件存在性。
2. **洗牌与双轨勘误断言**：使用固定种子 `mulberry32` 验证选项乱序与 `pinLast` 生效；验证 `compatible` vs `raw` 判分差异。
3. **模考组卷总分断言**：生成的模拟卷各题型数量与满分严格等于目标卷面总分（如 100 分）。
4. **持久化闭环断言**：`recordAttempt` → `overrideAttempt` → `exportJSON` → `resetAll` → `importJSON` 状态完全一致。
