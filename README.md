# Awesome Medicinal Chemistry

[![React](https://img.shields.io/badge/React-111827?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-111827?style=for-the-badge&logo=vite&logoColor=A78BFA)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-111827?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com/)
[![Python + RDKit](https://img.shields.io/badge/Python%20%2B%20RDKit-111827?style=for-the-badge&logo=python&logoColor=FBBF24)](https://www.rdkit.org/)

这是一个面向药学专业学生的药物化学复习工具。它提供分子结构可视化、智能记忆曲线和多种学习模式，帮助你更高效地掌握复杂的药物化学知识。

## ✨ 核心功能

### 五大学习模式

- **顺序学习**：循序渐进的记忆流程，包含四个阶段：辨识 → 熟悉 → 疗效 → 掌握。支持按章节筛选，可选顺序/乱序学习。
- **深度复习**：针对已掌握药物的强化复习，包含内部重学循环，系统会自动调整复习进度。
- **药物目录**：按章节浏览全部药物，支持搜索功能和快速查看详情，可开关特定药物是否纳入学习。
- **经典模式**：传统的卡片翻转模式，支持按章节筛选和特定类型筛选。
- **模拟考试**：选择章节进行模拟测试，包含"写药名"和"写结构"两种题型。

### 专业切换

- **药化专业**：完整的药物化学课程内容
- **非药化专业**：针对非药化专业的精简版本

### 拟真考试模式

- 开启后分子结构图像变为**黑白**显示
- 支持 0°/90°/180°/270° **随机旋转**，模拟真实考试环境
- 预生成旋转图片，文字标签不会跟着旋转

### 学习进度管理

- **智能抽认卡**：基于遗忘曲线的复习算法，自动安排学习计划
- **进度持久化**：使用 `localStorage` 自动保存学习状态
- **药物开关**：可在目录中禁用/启用特定药物，灵活调整学习范围

### 其他特性

- **考点精要**：每个药物都配有详细的考点说明，涵盖结构、临床应用等信息
- **分子结构可视化**：预渲染的 SVG 分子结构图，原子按照标准配色（氧红、氮蓝、硫黄等）
- **键盘快捷键**：答题后按 `Space` 或 `Enter` 快速进入下一题
- **响应式设计**：完美适配桌面端与移动端

## 技术栈

- **核心框架**: [React](https://react.dev/)
- **构建工具**: [Vite](https://vitejs.dev/)
- **样式方案**: [TailwindCSS](https://tailwindcss.com/)
- **图标库**: [Phosphor Icons](https://phosphoricons.com/)
- **分子渲染**: RDKit (Python 脚本预生成 SVG 图片)

## 🚀 快速开始

本地开发需要 Node.js 22。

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

## 部署

[Build 工作流](.github/workflows/build.yml) 在拉取请求中只构建和检查资源。推送到 `main` 后，检查通过才会通过 Wrangler 把 `dist` 发布到 [nomedchem](https://nomedchem.kimdungd74.workers.dev/)。需要重新发布时，在 Actions → Build → Run workflow 中选择 `main`。

部署使用仓库的 Actions Secrets `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。令牌需要目标账户的 Workers Scripts 编辑权限。请勿将令牌写入仓库。Fork 的仓库默认不发布。

## 项目结构

```
PharmChemMemo/
├── src/
│   ├── App.jsx           # 主应用组件（包含所有UI组件）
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
