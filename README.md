<p align="center">
  <img src="docs/butterfly.svg" alt="彩蝶飞落在药物化学应用图标上" width="360" height="122">
</p>

<h1 align="center">Awesome Medicinal Chemistry</h1>

<p align="center">
  <a href="https://github.com/egoist/mygo"><img src="docs/badges/mygo.svg?v=2" width="128" height="22" alt="MyGo · Desktop"></a>
  <a href="https://react.dev/"><img src="docs/badges/react.svg?v=2" width="90" height="22" alt="React · UI"></a>
  <a href="https://vite.dev/"><img src="docs/badges/vite.svg?v=2" width="91" height="22" alt="Vite · Build"></a>
  <a href="https://tailwindcss.com/"><img src="docs/badges/tailwindcss.svg?v=2" width="152" height="22" alt="Tailwind CSS · Styling"></a>
  <a href="https://www.rdkit.org/"><img src="docs/badges/python-rdkit.svg?v=2" width="118" height="22" alt="Python · RDKit"></a>
</p>

Awesome Medicinal Chemistry 是一款面向药学专业学生的药物化学复习工具。你可以按章节浏览药物，练习看结构认药名、看药名画结构，并根据学习进度安排复习。

项目使用 [MyGo](https://github.com/egoist/mygo) 构建跨平台桌面应用，桌面版与网页版共用 React 界面。当前的[打包工作流](.github/workflows/apps.yml) 支持构建 Windows x64 桌面版和 Android 移动版。

在主页的「设置」中可以开启或关闭自动检查更新、手动检查版本和导出完整备份。详见[更新与学习记录](docs/updates.md)。

## 应用截图

![药物目录，按章节浏览药物的分子结构、中英文名称和学习状态](docs/screenshots/drug-catalog.webp)

| 顺序学习 · 看结构选药名 | 经典默写 · 看药名画结构 |
| :---: | :---: |
| ![根据分子结构从四个药名中选择答案](docs/screenshots/sequential-study.webp) | ![用苯环和两个基团绘制阿司匹林](docs/screenshots/structure-drawing.webp) |

## ✨ 核心功能

### 五大学习模式

- **顺序学习**：按章节练习看结构选药名、回忆和看药名选结构。可选择顺序或乱序学习。
- **深度复习**：使用 [FSRS-7](docs/review.md) 分别安排认药名与画结构，评分时可预览下次复习间隔。
- **药物目录**：按章节浏览全部药物，支持搜索功能和快速查看详情，可开关特定药物是否纳入学习。
- **经典模式**：传统的卡片翻转模式，支持按章节筛选和特定类型筛选。
- **模拟考试**：选择章节进行模拟测试，包含"写药名"和"写结构"两种题型。

### 结构画板

经典模式选「默写」，或在深度复习中选「画结构」。手机常用工具在底部，两指可以缩放和平移。点右上角问号可查看完整操作和快捷键。

- **画键和环**。点击端点续画，拖至已有原子闭环。选中环模板后点已有键可稠合，拖动决定方向。点「基团」可接入 12 种可编辑的常用基团。
- **试画阿司匹林**。先放置苯环，再在相邻的两个顶点分别接入「羧基」和「乙酰氧基」。点「整理」调整布局，最后提交验证。
- **立体构型**。从手性中心向外画实楔键或虚楔键。双键两侧支链的位置决定顺反构型，未指定时可选交叉双键。顺铂需对照参考图自评。
- **键盘操作**。数字 1–3 选键级，4–5 选楔形键，6 选苯环。鼠标悬停在原子上时按 N、O 等直接替换。支持撤销、重做和复制粘贴 SMILES。
- **学习记录**。经典默写答错可在原图上修改。深度复习核对后手动评分。模拟考试按题保存图稿，仍可在纸上作答并标记完成，交卷不写入复习进度。

SVG 画板和 OpenChemLib 随应用离线打包。网页版、Windows 和 Android 共用 React 组件，MyGo 沿用现有窗口和打包配置。

### 专业切换

- **药化专业**：完整的药物化学课程内容
- **非药化专业**：针对非药化专业的精简版本

### 拟真考试模式

- 首页点「拟真模式」，可单独开关**黑白图像**和**随机旋转**。设置用于顺序学习、深度复习和经典模式，药物目录保留原图。
- 随机旋转从 0°、90°、180°、270° 中选择一个方向。同一道题的方向保持不变，元素符号始终正向显示。
- 模拟考试独立设置，默认两项都开启。续考沿用原试卷的颜色和方向。旧版拟真模式开启时两项都开，关闭时两项都关。

### 学习进度管理

- **智能抽认卡**：目标记忆保留率为 90%。原进度保留在认药名，掌握药的画结构进度从首次练习评分开始。
- **进度持久化**：使用 `localStorage` 自动保存学习状态
- **药物开关**：可在目录中禁用/启用特定药物，灵活调整学习范围

### 其他特性

- **考点精要**：每个药物都配有详细的考点说明，涵盖结构、临床应用等信息
- **分子结构可视化**：预渲染的 SVG 分子结构图，原子按照标准配色（氧红、氮蓝、硫黄等）
- **键盘快捷键**：答题后按 `Space` 或 `Enter` 快速进入下一题
- **响应式设计**：完美适配桌面端与移动端

## 技术栈

- **桌面框架**: [MyGo](https://github.com/egoist/mygo)（Go + WebView）
- **前端框架**: [React](https://react.dev/)
- **构建工具**: [Vite](https://vitejs.dev/)
- **样式方案**: [TailwindCSS](https://tailwindcss.com/)
- **图标库**: [Phosphor Icons](https://phosphoricons.com/)
- **分子渲染**: RDKit (Python 脚本预生成 SVG 图片)

## 🚀 快速开始

本地开发需要 Node.js 24 或更高版本。

1.  **克隆仓库**
    ```bash
    git clone https://github.com/PharmChemMemo/awesome-medicinal-chemistry.git
    cd awesome-medicinal-chemistry
    ```

2.  **安装依赖**
    ```bash
    npm ci
    ```

3.  **启动开发服务器**
    ```bash
    npm run dev
    ```

4.  **构建生产版本**
    ```bash
    npm run build
    ```

## 项目结构

```
PharmChemMemo/
├── main.go                # MyGo 桌面应用入口
├── mygo.json              # 应用信息与打包配置
├── docs/screenshots/      # README 应用截图
├── src/
│   ├── App.jsx           # 主应用组件
│   ├── sketch/           # 结构画板、手势、图形和判题适配
│   ├── data.json          # 药化专业药物数据
│   ├── 非药化专业.json     # 非药化专业药物数据
│   ├── keyPointsData.js   # 考点精要数据库
│   └── index.css          # 全局样式
├── public/
│   └── assets/
│       ├── images/        # 彩色分子结构图
│       ├── images_mono/   # 黑白分子结构图（含旋转版本）
│       ├── images_non_med/       # 非药化专业彩色图
│       └── images_non_med_mono/  # 非药化专业黑白图
├── docs/reference/        # 教学日历文本
├── ppt_content/           # 考点生成使用的课件文本
├── scripts/               # Python 脚本（图片生成、数据验证等）
└── dist/                  # 运行 npm run build 后生成
```

## 项目维护者

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/Morphine-Hydrochloride">
        <img src="https://avatars.githubusercontent.com/u/248192531?s=144" width="72" height="72" alt="Morphine-Hydrochloride 的 GitHub 头像"><br>
        <strong>@Morphine-Hydrochloride</strong>
      </a>
    </td>
    <td align="center">
      <a href="https://github.com/Irzos">
        <img src="https://avatars.githubusercontent.com/u/170930864?s=144" width="72" height="72" alt="Irzos 的 GitHub 头像"><br>
        <strong>@Irzos</strong>
      </a>
    </td>
  </tr>
</table>
