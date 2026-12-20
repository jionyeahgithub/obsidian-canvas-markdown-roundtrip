# Canvas Markdown Roundtrip（Canvas ⇄ Markdown）

[English](README.md) · [格式规则](docs/FORMAT.md) · [验证记录](docs/VALIDATION.md)

一款免费、纯本地的 Obsidian 社区插件：把 **Canvas 画布转换成干净、像人写的 Markdown 文档**，也可以从 Markdown 生成结构清楚、布局整齐的 Canvas。它不会把节点编号、坐标、Base64、HTML 注释或隐藏元数据塞进正文。

![Obsidian 中的转换预览](docs/images/canvas-to-markdown-preview.png)

## 功能

- **Canvas → Markdown**：自动整理成 H2 章节；提取自然的短标题；保留代码块、表格、公式、任务列表、嵌入笔记与链接；用原生 callout 表达分组；用可点击的 `→` 链接表达连线及标签。
- **文本卡里的 Markdown 仍然是 Markdown。** 卡片内任意级别的标题、列表、引用、表格、代码块、链接，甚至看起来像连线的行，都不会被误当作文档结构。富文本卡使用可见的 `canvas-card` callout；短的纯文本卡仍直接作为简单标题。
- **不会误改节点类型。** 文件与链接节点使用可见的 `canvas-file` / `canvas-link` 容器，普通文本卡里的 `![[嵌入]]` 或 `<https://…>` 仍保持为文本。
- **Markdown → Canvas**：根据标题层级识别卡片；自动分层布局；单独排布分组，分组框只包围自己的成员；卡片高度估算合理；输出合法 JSON Canvas。
- **正文干净**：生成文档中没有机器编号、坐标、base64、占位注释或插件水印。长段落会获得自然的短标题，完整原文原样留在正文中，不会被生硬截断成很长的标题。
- **安全确认**：先展示精确预览和目标路径。目标已存在且内容不同时必须点击单独的红色 **替换目标文件** 按钮；目标完全相同时只提供“关闭”。
- **尽量无损地往返**：默认在隐藏目录 `.canvas-markdown-roundtrip/` 中保存最近一对精确的 Markdown 与 Canvas 文本。源文件未改动时，可逐字节恢复另一侧；文档中没有为此加入任何可见或不可见字符。
- **在 Obsidian 里真的能点**：写入文件的是通用 GFM 形式 `[标题](#slug)`；在 Obsidian 渲染时由插件在内存中映射为它认识的真实标题文本。实测点击可从“Why it works”跳转到对应标题，正文文件无需改动。
- **兼容真实 Obsidian 笔记。** 卡片内部的普通 Markdown 标题在容器中保持原始级别；YAML frontmatter 与不匹配的 H1 仍由快照保留。
- **完整中文界面**：中文环境下命令、预览、设置、提示均为中文；同时提供英文界面。没有网络请求、遥测、广告或账号。

![合成演示 Canvas](docs/images/source-canvas.png)

## 安装

### 社区插件市场

在 Obsidian 的 **设置 → 第三方插件 → 浏览** 搜索 **Canvas Markdown Roundtrip**。插件已上架 Obsidian 官方社区目录，并通过了自动审查。

### 手动 / 开发安装

1. 下载 Release 资源，或本地构建。
2. 把 `main.js`、`manifest.json`、`styles.css` 放到：

   ```text
   你的仓库/.obsidian/plugins/canvas-markdown-roundtrip/
   ```

3. 重载 Obsidian，在“第三方插件”中启用 **Canvas Markdown Roundtrip**。

要求 Obsidian 1.13.0 或更新版本；桌面与移动端均可使用。

## 使用

打开一个 `.canvas` 或 `.md` 文件后，可以：

- 点击左侧功能区的左右箭头按钮；
- 在命令面板运行 **转换当前文件**；
- 运行 **将 Canvas 转换为 Markdown** 或 **将 Markdown 转换为 Canvas**；
- 在文件列表中右键该文件，选择转换。

预览会显示目标文件、章节/连线/分组数量、提示和完整输出。确认后会在同目录写出同名另一种文件（`note.canvas` ↔ `note.md`）。

命令 ID 为：

- `canvas-markdown-roundtrip:canvas-to-markdown`
- `canvas-markdown-roundtrip:markdown-to-canvas`
- `canvas-markdown-roundtrip:convert-current-file`

插件没有设置默认快捷键，不会抢占已有快捷键。

## 生成的文档长什么样

````markdown
# 画布笔记

> [!canvas-group] 调研
> [产品](#产品) · [方案 A](#方案-a) · [卡片内标题](#卡片内标题)

## 产品

> [!canvas-card]
> 产品
>
> 一句简短的介绍。

- → [方案 A](#方案-a) — 解释
- → [卡片内标题](#卡片内标题)

## 方案 A

正文保留普通 Markdown：**加粗**、列表、代码、表格等。

## 卡片内标题

> [!canvas-card]
> # 卡片内标题
>
> - 列表项一
> - 列表项二
````

正文没有人为编号、坐标、空标记行或插件水印。唯一的结构 callout 都是可见的标准 Markdown：`canvas-group` 表示分组，`canvas-card` / `canvas-file` / `canvas-link` 表示卡片字面内容。连线使用普通 Markdown 链接。完整规则见 [格式说明](docs/FORMAT.md)：包括卡片内部标题如何原样保留，以及 Markdown 的原始章节顺序如何在“向前/向后连线”下保持。

## 设置

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| 显示文档标题 | 开 | 用文件名生成 H1；若与首节标题重复则不生成。 |
| 包含连线 | 开 | 在来源章节末尾输出可点击的连线链接。 |
| 转换前预览 | 开 | 写文件前查看精确结果与覆盖提示。 |
| 转换后打开 | 开 | 在新标签页打开结果。 |
| 卡片宽度 | 420 px | 从 Markdown 生成 Canvas 时的卡片宽度。 |
| 水平 / 垂直间距 | 96 / 48 px | 自动布局间距。 |
| 网格最大列数 | 3 | 没有连线的卡片最多分成几列。 |
| 保留精确往返 | 开 | 维护隐藏的 `.canvas-markdown-roundtrip/` 配对快照。 |

设置在说明（设置 → Canvas Markdown Roundtrip）中可直接搜索；界面跟随 Obsidian 语言，在中文环境显示中文。

## 隐私

插件只通过 Obsidian Vault API 读写当前仓库中的本地文件：

- 不发起任何网络请求；
- 没有遥测、统计、广告、账号或付费功能；
- 隐藏的往返快照只保存在当前仓库里，不会离开你的电脑。

详见 [PRIVACY.md](PRIVACY.md)。

## 兼容性与已知边界

- JSON Canvas 1.0：text、file、link、group 四类节点，带标签的连线及颜色。
- 已在 Obsidian 1.15.1（安装器 1.15.1）实测；最低要求 1.13.0。
- “干净 Markdown”是对画布的可读投影，不是所有装饰字段的逐字节档案。没有可用快照时，颜色、精确位置与尺寸、连接到分组的边等不会出现在正文中，其中不能映射的情况会给出提示。
- 没有快照时，嵌套/重叠分组的布局是尽力而为；有有效快照时可恢复原画布。
- YAML frontmatter 和与文件名不同的 H1 不会被塞进卡片；保留精确往返开启时，它们在未改动的往返中会随快照恢复。关闭快照后，这些文档级信息不是 Canvas 原生字段。
- Obsidian 打开 Canvas 后可能自动重排 JSON 空白、按比例调整文件节点的宽高。插件判断“源文件是否未改”时把这些特定归一化视为未改动，不会因此丢失布局恢复。

## 验证

本项目按实证方式开发：

- TypeScript 类型检查 + Obsidian 推荐规则 ESLint；
- **45 个 Vitest 自动测试**：单元、服务状态、随机生成画布的往返、无杂乱字符、固定点；
- **真实 Obsidian 1.15.1 窗口中的 57 条 E2E 断言**：通过 Obsidian 官方 CLI 操作，验证预览、确认/取消/替换、真实点击标题跳转、快照还原、隐藏状态、生成 Canvas 的可见渲染、文本卡内 Markdown 的原生 callout 渲染、无 JS 错误；
- 对 **10 个真实仓库 Canvas 文件**的只读验证：424 个节点、414 条连线、1 个分组；10/10 合法、10/10 规范往返幂等、10/10 输出无状态垃圾、全部内容载荷原样保留、原文件未被改动。

详见 [docs/VALIDATION.md](docs/VALIDATION.md)。README 中的截图来自真实 Obsidian 窗口。

## 开发

```bash
npm install
npm run check          # ESLint + 45 个测试 + 类型检查 + 生产构建
npm run build          # 生成 main.js（不提交到 Git）
npm run prepare:test-vault
# 在 Obsidian 中打开 test-vault 并开启官方 CLI 后：
npm run test:obsidian
# 可选：只读验证另一个真实仓库
npm run validate:vault -- /path/to/vault
```

`test-vault/` 与 `artifacts/` 是生成目录并已加入 `.gitignore`。测试仓库全部为合成数据。

## 发布状态

0.2.0 已上架 Obsidian 官方社区目录并通过自动审查（Health: Excellent、Review: Passed）。GitHub Release 已发布并核验了 `main.js`、`manifest.json`、`styles.css` 三个附件；仓库以 MIT 许可证公开。可见[社区插件页面](https://community.obsidian.md/plugins/canvas-markdown-roundtrip)与[发布清单](docs/SUBMISSION.md)。

## 咖啡打赏

Canvas Markdown Roundtrip 免费、本地运行。如果它为你节省了时间，可以自愿
请作者喝杯咖啡。打赏不会解锁任何额外功能。

### 微信支付

<img src="docs/images/donate-wechat.jpg" alt="微信支付收款码" width="200" />

### 支付宝

<img src="docs/images/donate-alipay.jpg" alt="支付宝收款码" width="200" />

请使用对应的 App 扫码，并在确认前核对 App 中显示的收款人信息。

## 许可证

[MIT](LICENSE) © 2026 jionyeahgithub
