import { getLanguage } from 'obsidian';
import type { ConversionWarning, ConversionWarningCode } from './core/types';

const EN = {
	commands: {
		canvasToMarkdown: 'Convert Canvas to Markdown',
		markdownToCanvas: 'Convert Markdown to Canvas',
		convertCurrent: 'Convert current file',
	},
	ribbon: 'Convert current file…',
	menu: {
		canvas: 'Convert Canvas to Markdown…',
		markdown: 'Convert Markdown to Canvas…',
	},
	modal: {
		target: 'Target',
		preview: 'Preview',
		warnings: 'Warnings',
		sections: 'sections',
		connections: 'connections',
		groups: 'groups',
		overwrite: 'The target already exists with different content. Converting will replace it.',
		identical: 'The target is already identical. No changes are needed.',
		restored: 'The unchanged source and target were restored byte for byte from round-trip data.',
		cancel: 'Cancel',
		close: 'Close',
		convert: 'Convert',
		replace: 'Replace target',
		working: 'Converting…',
		failed: 'Conversion failed: ',
	},
	notice: {
		unsupported: 'Open a Markdown or Canvas file first.',
		already: 'Already up to date: {path}',
		converted: 'Converted to {path}.',
		stateFailed: 'Converted, but lossless round-trip data could not be saved: {message}',
	},
	settings: {
		showDocumentTitle: 'Show document title',
		showDocumentTitleDesc:
			'Add the file name as an H1 unless it would repeat the first section.',
		includeConnections: 'Include connections',
		includeConnectionsDesc:
			'Render Canvas connections as navigation links below their source section.',
		previewBeforeConverting: 'Preview before converting',
		previewBeforeConvertingDesc:
			'Show a preview and confirm before writing or replacing the target.',
		openAfterConverting: 'Open after converting',
		openAfterConvertingDesc: 'Open the converted file in a new tab.',
		layoutHeading: 'Canvas layout',
		cardWidth: 'Card width',
		cardWidthDesc: 'Width in pixels for cards created from Markdown.',
		horizontalGap: 'Horizontal spacing',
		horizontalGapDesc: 'Gap in pixels between columns on the generated Canvas.',
		verticalGap: 'Vertical spacing',
		verticalGapDesc: 'Gap in pixels between cards in a column.',
		maxGridColumns: 'Maximum grid columns',
		maxGridColumnsDesc: 'Maximum columns used when cards are not connected.',
		roundTripHeading: 'Round-trip data',
		preserveRoundTripData: 'Preserve exact round trips',
		preserveRoundTripDataDesc:
			'Keep the last exact Markdown + Canvas pair in the hidden .canvas-markdown-roundtrip folder. Unedited files restore byte for byte; the documents themselves stay clean.',
		resetDefaults: 'Restore defaults',
		resetDefaultsDesc: 'Reset all Canvas Markdown Roundtrip settings to their defaults.',
		resetButton: 'Restore',
	},
};

const ZH: typeof EN = {
	commands: {
		canvasToMarkdown: '将 Canvas 转换为 Markdown',
		markdownToCanvas: '将 Markdown 转换为 Canvas',
		convertCurrent: '转换当前文件',
	},
	ribbon: '转换当前文件…',
	menu: {
		canvas: '转换为 Markdown…',
		markdown: '转换为 Canvas…',
	},
	modal: {
		target: '目标文件',
		preview: '预览',
		warnings: '提示',
		sections: '节',
		connections: '条连线',
		groups: '个分组',
		overwrite: '目标文件已存在且内容不同。继续转换将替换它。',
		identical: '目标文件已经与转换结果完全一致，无需更改。',
		restored: '未改动的源文件与目标文件已按往返数据逐字节还原。',
		cancel: '取消',
		close: '关闭',
		convert: '转换',
		replace: '替换目标文件',
		working: '正在转换…',
		failed: '转换失败：',
	},
	notice: {
		unsupported: '请先打开一个 Markdown 或 Canvas 文件。',
		already: '已是最新：{path}',
		converted: '已转换为：{path}',
		stateFailed: '已转换，但无法保存无损往返数据：{message}',
	},
	settings: {
		showDocumentTitle: '显示文档标题',
		showDocumentTitleDesc: '把文件名作为一级标题；若与首节标题重复则不添加。',
		includeConnections: '包含连线',
		includeConnectionsDesc: '在来源章节末尾以可点击的导航链接呈现 Canvas 连线。',
		previewBeforeConverting: '转换前预览',
		previewBeforeConvertingDesc: '写入或替换目标文件之前显示预览并确认。',
		openAfterConverting: '转换后打开',
		openAfterConvertingDesc: '在新标签页中打开转换后的文件。',
		layoutHeading: 'Canvas 布局',
		cardWidth: '卡片宽度',
		cardWidthDesc: '由 Markdown 创建卡片时的像素宽度。',
		horizontalGap: '水平间距',
		horizontalGapDesc: '自动生成的 Canvas 中各列之间的像素间距。',
		verticalGap: '垂直间距',
		verticalGapDesc: '同一列中各卡片之间的像素间距。',
		maxGridColumns: '网格最大列数',
		maxGridColumnsDesc: '卡片彼此没有连线时，网格布局使用的最大列数。',
		roundTripHeading: '无损往返数据',
		preserveRoundTripData: '保留精确往返',
		preserveRoundTripDataDesc:
			'在隐藏的 .canvas-markdown-roundtrip 文件夹中保存最近一次精确的 Markdown 与 Canvas 配对。未改动的文件可以逐字节还原，文档本身保持干净。',
		resetDefaults: '恢复默认值',
		resetDefaultsDesc: '把 Canvas Markdown Roundtrip 的所有设置恢复为默认值。',
		resetButton: '恢复',
	},
};

export type Strings = typeof EN;

const ZH_WARNINGS: Record<ConversionWarningCode, string> = {
	'invalid-canvas': 'Canvas 数据无效。',
	'unknown-node-type': '已跳过不支持的节点类型，原始 Canvas 保持不变。',
	'edge-endpoint-missing': '有一条连线的端点不存在，已跳过。',
	'edge-incident-to-group': '与分组相连的连线仅保留在无损往返数据中。',
	'duplicate-node-id': '节点 id 不唯一；连线使用首次出现的节点。',
	'duplicate-edge-id': '连线 id 不唯一。',
	'empty-text-node': '空的文本节点已整理为 Untitled。',
	'empty-markdown': '没有可放入 Canvas 的 Markdown 内容。',
	'no-sections': '没有找到可转换的文本、文件或链接节点。',
	'unresolved-link': '有链接找不到目标章节；已把原始行保留在正文中。',
	'ambiguous-link': '有链接匹配多个章节；使用了第一个。',
	'title-mismatch': 'H1 是文档标题而不是卡片；Canvas 使用文件名，无损往返数据会恢复原 H1。',
	'frontmatter-not-in-canvas':
		'YAML frontmatter 不会放入 Canvas 卡片；无损往返数据会为反向转换保留它。',
	'non-integer-geometry': 'Canvas 坐标或尺寸不是整数。',
	'duplicate-id-regenerated': '重复的 id 已重新生成。',
	'unknown-heading-level': '存在无法映射的标题层级。',
	'unsupported-node': '不支持的节点已跳过。',
	'invalid-card-container': '卡片容器内的文件嵌入或链接格式无效，已按普通文本卡片处理。',
	'state-save-failed': '转换成功，但无损往返数据未能保存。',
};

export function strings(): Strings {
	const language = getLanguage().toLowerCase();
	return language.startsWith('zh') ? ZH : EN;
}

export function warningText(warning: ConversionWarning): string {
	return getLanguage().toLowerCase().startsWith('zh')
		? (ZH_WARNINGS[warning.code] ?? warning.message)
		: warning.message;
}
