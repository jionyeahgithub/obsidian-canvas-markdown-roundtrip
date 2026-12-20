import { layoutCanvas } from './layout';
import type { LayoutEdgeInput, LayoutGroupInput, LayoutNodeInput } from './layout';
import { parseBridgeMarkdown } from './markdown-document';
import { CANVAS_METADATA_KEY } from './types';
import type {
	CanvasDocument,
	ConversionWarning,
	MarkdownToCanvasOptions,
	MarkdownToCanvasResult,
	MarkdownToCanvasStats,
} from './types';

/** Turn the clean Markdown profile, or an ordinary Markdown outline, into a Canvas document. */
export function markdownToCanvas(
	markdown: string,
	options: MarkdownToCanvasOptions = {},
): MarkdownToCanvasResult {
	const parsed = parseBridgeMarkdown(markdown);
	const warnings: ConversionWarning[] = [...parsed.warnings];
	const nodes: LayoutNodeInput[] = [];
	const sectionToNode = new Map<number, number>();

	if (parsed.preamble) {
		nodes.push({ type: 'text', text: parsed.preamble });
	}
	const offset = nodes.length;

	parsed.sections.forEach((section, index) => {
		if (section.kind === 'file' && section.file) {
			nodes.push({
				type: 'file',
				file: section.file,
				...(section.subpath ? { subpath: section.subpath } : {}),
			});
		} else if (section.kind === 'link' && section.url) {
			nodes.push({ type: 'link', url: section.url });
		} else {
			nodes.push({ type: 'text', text: section.text });
		}
		sectionToNode.set(index, offset + index);
	});

	const edges: LayoutEdgeInput[] = [];
	for (let sourceIndex = 0; sourceIndex < parsed.sections.length; sourceIndex++) {
		const sourceNode = sectionToNode.get(sourceIndex);
		if (sourceNode === undefined) continue;
		for (const connection of parsed.sections[sourceIndex]!.connections) {
			const targetNode = sectionToNode.get(connection.targetIndex);
			if (targetNode === undefined) continue;
			edges.push({
				source: sourceNode,
				target: targetNode,
				...(connection.label ? { label: connection.label } : {}),
			});
		}
	}

	const groups: LayoutGroupInput[] = parsed.groups.map((group) => ({
		label: group.label,
		members: group.members
			.map((sectionIndex) => sectionToNode.get(sectionIndex))
			.filter((index): index is number => index !== undefined),
	}));

	if (
		parsed.documentTitle &&
		options.filename &&
		parsed.documentTitle !== options.filename &&
		options.documentTitle !== parsed.documentTitle
	) {
		warnings.push({
			code: 'title-mismatch',
			message: `The H1 “${parsed.documentTitle}” is a document title, not a card. A Canvas is named “${options.filename}”; lossless round-trip data restores the original H1.`,
		});
	}

	if (nodes.length === 0) {
		warnings.push({
			code: 'empty-markdown',
			message: 'No Markdown content was available to place on the Canvas.',
		});
	}

	const canvas: CanvasDocument = layoutCanvas(nodes, edges, groups, options);
	if (nodes.length === 0) {
		canvas.edges = [];
		if (groups.length === 0) canvas.nodes = [];
	}
	// Section order is meaningful even when a link points backwards. Store it
	// in an invisible top-level extension that Obsidian preserves.
	canvas[CANVAS_METADATA_KEY] = {
		version: 1,
		order: canvas.nodes
			.filter((node) => node.type !== 'group')
			.map((node) => node.id),
	};

	let textNodes = 0;
	let fileNodes = 0;
	let linkNodes = 0;
	for (const node of nodes) {
		if (node.type === 'text') textNodes++;
		else if (node.type === 'file') fileNodes++;
		else linkNodes++;
	}
	const stats: MarkdownToCanvasStats = {
		sections: parsed.sections.length,
		nodes: nodes.length,
		textNodes,
		fileNodes,
		linkNodes,
		groups: groups.length,
		connections: edges.length,
		unresolvedLinks: warnings.filter((warning) => warning.code === 'unresolved-link').length,
	};

	return {
		canvas,
		canvasText: `${JSON.stringify(canvas, null, '\t')}\n`,
		stats,
		warnings,
	};
}
