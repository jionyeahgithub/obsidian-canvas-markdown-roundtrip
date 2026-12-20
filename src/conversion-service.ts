import type { App, TFile } from 'obsidian';
import { normalizePath } from 'obsidian';
import { BridgeStateStore, pairStem } from './bridge-state';
import type { BridgeState } from './bridge-state';
import {
	canvasToMarkdown,
	markdownToCanvas,
	parseCanvasText,
} from './core';
import type {
	CanvasToMarkdownStats,
	ConversionWarning,
	MarkdownToCanvasStats,
} from './core';
import type { CanvasMarkdownSettings } from './settings';
import { settingsSignature } from './settings';

export type ConversionDirection = 'canvas-to-markdown' | 'markdown-to-canvas';

export interface ConversionSummary {
	sections: number;
	connections: number;
	groups: number;
	nodes: number;
	fileNodes: number;
	linkNodes: number;
}

export interface PreparedConversion {
	direction: ConversionDirection;
	sourcePath: string;
	sourceText: string;
	targetPath: string;
	targetFile: TFile | null;
	targetText: string | null;
	outputText: string;
	identical: boolean;
	warnings: ConversionWarning[];
	summary: ConversionSummary;
	restoredSnapshot: boolean;
}

export interface CommitResult {
	file: TFile | null;
	warnings: ConversionWarning[];
}

function extensionOf(file: TFile): string {
	return file.extension.toLowerCase();
}

export function directionForFile(file: TFile): ConversionDirection | null {
	const extension = extensionOf(file);
	if (extension === 'canvas') return 'canvas-to-markdown';
	if (extension === 'md') return 'markdown-to-canvas';
	return null;
}

function targetPathFor(file: TFile, direction: ConversionDirection): string {
	return normalizePath(`${pairStem(file.path)}.${direction === 'canvas-to-markdown' ? 'md' : 'canvas'}`);
}

function emptySummary(): ConversionSummary {
	return { sections: 0, connections: 0, groups: 0, nodes: 0, fileNodes: 0, linkNodes: 0 };
}

function summaryFromCanvasStats(stats: CanvasToMarkdownStats): ConversionSummary {
	return {
		sections: stats.sections,
		connections: stats.connections,
		groups: stats.groups,
		nodes: stats.nodes,
		fileNodes: stats.fileNodes,
		linkNodes: stats.linkNodes,
	};
}

function summaryFromMarkdownStats(stats: MarkdownToCanvasStats): ConversionSummary {
	return {
		sections: stats.sections,
		connections: stats.connections,
		groups: stats.groups,
		nodes: stats.nodes,
		fileNodes: stats.fileNodes,
		linkNodes: stats.linkNodes,
	};
}

function summaryFromCanvasText(text: string): ConversionSummary | null {
	const parsed = parseCanvasText(text);
	if (!parsed.canvas) return null;
	let fileNodes = 0;
	let linkNodes = 0;
	let textNodes = 0;
	let groups = 0;
	for (const node of parsed.canvas.nodes) {
		if (node.type === 'file') fileNodes++;
		else if (node.type === 'link') linkNodes++;
		else if (node.type === 'group') groups++;
		else if (node.type === 'text') textNodes++;
	}
	return {
		sections: fileNodes + linkNodes + textNodes,
		connections: parsed.canvas.edges.length,
		groups,
		nodes: parsed.canvas.nodes.length,
		fileNodes,
		linkNodes,
	};
}

function markdownEquivalent(left: string, right: string): boolean {
	return left.replace(/\r\n?/g, '\n').trimEnd() === right.replace(/\r\n?/g, '\n').trimEnd();
}

/**
 * Obsidian may rewrite a Canvas after opening it: JSON whitespace changes and
 * file-node boxes snap to the file's aspect ratio. Those are renderer
 * normalizations, not user edits. Compare everything else, with ids sorted so
 * array order alone does not invalidate an unchanged pair.
 */
function canvasEquivalent(left: string, right: string): boolean {
	const parse = (text: string): Record<string, unknown> | null => {
		try {
			const value: unknown = JSON.parse(text);
			return value && typeof value === 'object' && !Array.isArray(value)
				? (value as Record<string, unknown>)
				: null;
		} catch {
			return null;
		}
	};
	const a = parse(left);
	const b = parse(right);
	if (!a || !b) return left === right;
	const normalize = (value: Record<string, unknown>): string => {
		const copy = JSON.parse(JSON.stringify(value)) as {
			nodes?: Array<Record<string, unknown>>;
			edges?: Array<Record<string, unknown>>;
		};
		for (const node of copy.nodes ?? []) {
			if (node.type === 'file' || node.type === 'link') {
				delete node.width;
				delete node.height;
			}
		}
		copy.nodes = [...(copy.nodes ?? [])].sort((x, y) => String(x.id).localeCompare(String(y.id)));
		copy.edges = [...(copy.edges ?? [])].sort((x, y) => String(x.id).localeCompare(String(y.id)));
		return JSON.stringify(copy);
	};
	return normalize(a) === normalize(b);
}

/**
 * All file access and conversion policy lives here so the preview UI and the
 * commands share exactly the same safety checks.
 */
export class ConversionService {
	readonly stateStore: BridgeStateStore;

	constructor(
		private readonly app: App,
		private readonly getSettings: () => CanvasMarkdownSettings,
	) {
		this.stateStore = new BridgeStateStore(app);
	}

	async prepare(file: TFile): Promise<PreparedConversion> {
		const direction = directionForFile(file);
		if (!direction) throw new Error('Only Markdown and Canvas files can be converted.');
		const settings = this.getSettings();
		const sourceText = await this.app.vault.read(file);
		const targetPath = targetPathFor(file, direction);
		const targetFile = this.app.vault.getFileByPath(targetPath);
		const targetText = targetFile ? await this.app.vault.read(targetFile) : null;
		let outputText = '';
		let warnings: ConversionWarning[] = [];
		let summary = emptySummary();
		let restoredSnapshot = false;

		const state = settings.preserveRoundTripData
			? await this.stateStore.read(file.path)
			: null;
		const stateCanvasIsValid = state ? parseCanvasText(state.canvas).canvas !== null : false;
		if (state && stateCanvasIsValid && state.signature === settingsSignature(settings)) {
			const sourceMatches =
				direction === 'canvas-to-markdown'
					? canvasEquivalent(state.canvas, sourceText)
					: markdownEquivalent(state.markdown, sourceText);
			if (sourceMatches) {
				outputText = direction === 'canvas-to-markdown' ? state.markdown : state.canvas;
				restoredSnapshot = true;
				summary = summaryFromCanvasText(state.canvas) ?? emptySummary();
			}
		}

		if (!restoredSnapshot) {
			if (direction === 'canvas-to-markdown') {
				const parsed = parseCanvasText(sourceText);
				if (!parsed.canvas) {
					throw new Error(parsed.errors.join('\n'));
				}
				const result = canvasToMarkdown(parsed.canvas, {
					documentTitle: file.basename,
					includeDocumentTitle: settings.showDocumentTitle,
					includeConnections: settings.includeConnections,
				});
				outputText = result.markdown;
				warnings = result.warnings;
				summary = summaryFromCanvasStats(result.stats);
			} else {
				const result = markdownToCanvas(sourceText, {
					filename: file.basename,
					cardWidth: settings.cardWidth,
					horizontalGap: settings.horizontalGap,
					verticalGap: settings.verticalGap,
					maxGridColumns: settings.maxGridColumns,
				});
				outputText = result.canvasText;
				warnings = result.warnings;
				summary = summaryFromMarkdownStats(result.stats);
			}
		}

		return {
			direction,
			sourcePath: file.path,
			sourceText,
			targetPath,
			targetFile,
			targetText,
			outputText,
			identical: targetText !== null && targetText === outputText,
			warnings,
			summary,
			restoredSnapshot,
		};
	}

	async commit(prepared: PreparedConversion): Promise<CommitResult> {
		const settings = this.getSettings();
		const warnings: ConversionWarning[] = [];
		let targetFile = prepared.targetFile;

		if (!prepared.identical) {
			if (targetFile) {
				await this.app.vault.process(targetFile, () => prepared.outputText);
			} else {
				targetFile = await this.app.vault.create(prepared.targetPath, prepared.outputText);
			}
		}

		const finalFile = targetFile ?? this.app.vault.getFileByPath(prepared.targetPath);
		if (settings.preserveRoundTripData) {
			const state: BridgeState = {
				version: 1,
				markdown:
					prepared.direction === 'canvas-to-markdown' ? prepared.outputText : prepared.sourceText,
				canvas:
					prepared.direction === 'canvas-to-markdown' ? prepared.sourceText : prepared.outputText,
				signature: settingsSignature(settings),
				updatedAt: new Date().toISOString(),
			};
			try {
				await this.stateStore.write(prepared.sourcePath, state);
			} catch (error) {
				warnings.push({
					code: 'state-save-failed',
					message: `The conversion succeeded, but lossless round-trip data could not be saved: ${
						error instanceof Error ? error.message : String(error)
					}`,
				});
			}
		} else {
			await this.stateStore.remove(prepared.sourcePath);
		}

		if (settings.openAfterConverting && finalFile) {
			const leaf = this.app.workspace.getLeaf('tab');
			await leaf.openFile(finalFile);
		}
		return { file: finalFile, warnings };
	}
}
