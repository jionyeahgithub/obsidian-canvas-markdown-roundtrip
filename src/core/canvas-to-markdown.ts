import GithubSlugger from 'github-slugger';
import {
	deriveFileNodeTitle,
	deriveLinkNodeTitle,
	deriveTextNodePresentation,
	makeTitleUnique,
} from './node-title';
import {
	escapeInlineLiteral,
	escapeLinkLabel,
	headingText,
	isHeading,
	normalizeNewlines,
	parseMarkdown,
	trimBlankLines,
} from './markdown-utils';
import { CANVAS_METADATA_KEY } from './types';
import type {
	CanvasDocument,
	CanvasEdge,
	CanvasGroupNode,
	CanvasNode,
	CanvasToMarkdownOptions,
	CanvasToMarkdownResult,
	CanvasToMarkdownStats,
	ConversionWarning,
} from './types';

interface PreparedNode {
	index: number;
	node: CanvasNode;
	title: string;
	body: string;
	slug: string;
}

interface ResolvedEdge {
	source: number;
	target: number;
	edge: CanvasEdge;
}

function centerInside(node: CanvasNode, group: CanvasGroupNode): boolean {
	const cx = node.x + node.width / 2;
	const cy = node.y + node.height / 2;
	return (
		cx >= group.x &&
		cx <= group.x + group.width &&
		cy >= group.y &&
		cy <= group.y + group.height
	);
}

function stringValue(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

/** Deterministic traversal from roots, following outgoing edges in file order. */
function orderContentIndexes(
	contentNodes: CanvasNode[],
	edges: CanvasEdge[],
	issues: ResolvedEdge[],
	warnings: ConversionWarning[],
): number[] {
	const firstById = new Map<string, number>();
	contentNodes.forEach((node, index) => {
		if (firstById.has(node.id)) {
			warnings.push({
				code: 'duplicate-node-id',
				message: `Node id “${node.id}” is not unique; edges use its first occurrence.`,
			});
		} else {
			firstById.set(node.id, index);
		}
	});

	const outgoing = new Map<number, number[]>();
	const indegree = new Array<number>(contentNodes.length).fill(0);
	for (const edge of edges) {
		const source = firstById.get(edge.fromNode);
		const target = firstById.get(edge.toNode);
		if (source === undefined || target === undefined) continue;
		issues.push({ source, target, edge });
		outgoing.set(source, [...(outgoing.get(source) ?? []), target]);
		indegree[target] = (indegree[target] ?? 0) + 1;
	}

	const visited = new Set<number>();
	const order: number[] = [];
	const visit = (index: number): void => {
		if (visited.has(index)) return;
		visited.add(index);
		order.push(index);
		for (const target of outgoing.get(index) ?? []) visit(target);
	};

	for (let index = 0; index < contentNodes.length; index++) {
		if ((indegree[index] ?? 0) === 0) visit(index);
	}
	for (let index = 0; index < contentNodes.length; index++) {
		if (!visited.has(index)) visit(index);
	}
	return order;
}

function formatLink(title: string, slug: string): string {
	return `[${escapeLinkLabel(title)}](#${slug})`;
}

function applyStoredOrder(
	canvas: CanvasDocument,
	contentNodes: CanvasNode[],
	fallbackOrder: number[],
): number[] {
	const metadata = canvas[CANVAS_METADATA_KEY];
	if (!metadata || typeof metadata !== 'object') return fallbackOrder;
	const record = metadata as { version?: unknown; order?: unknown };
	if (record.version !== 1 || !Array.isArray(record.order)) return fallbackOrder;
	const firstIndexById = new Map<string, number>();
	contentNodes.forEach((node, index) => {
		if (!firstIndexById.has(node.id)) firstIndexById.set(node.id, index);
	});
	const ordered: number[] = [];
	const seen = new Set<number>();
	for (const rawId of record.order) {
		if (typeof rawId !== 'string') continue;
		const index = firstIndexById.get(rawId);
		if (index !== undefined && !seen.has(index)) {
			ordered.push(index);
			seen.add(index);
		}
	}
	for (const index of fallbackOrder) {
		if (!seen.has(index)) ordered.push(index);
	}
	return ordered.length > 0 ? ordered : fallbackOrder;
}

function titleKey(value: string): string {
	return value
		.normalize('NFKC')
		.toLocaleLowerCase()
		.replace(/[\s\p{P}\p{S}]+/gu, '');
}

export function canvasToMarkdown(
	canvas: CanvasDocument,
	options: CanvasToMarkdownOptions = {},
): CanvasToMarkdownResult {
	const warnings: ConversionWarning[] = [];
	const includeTitle = options.includeDocumentTitle ?? true;
	const includeConnections = options.includeConnections ?? true;
	const nodes = Array.isArray(canvas.nodes) ? canvas.nodes : [];
	const edges = Array.isArray(canvas.edges) ? canvas.edges : [];

	const groups: CanvasGroupNode[] = [];
	const contentNodes: CanvasNode[] = [];
	const supportedTypes = new Set(['text', 'file', 'link', 'group']);
	const unknownTypes = new Set<string>();
	for (const node of nodes) {
		if (!node || typeof node !== 'object') continue;
		if (node.type === 'group') {
			groups.push(node as CanvasGroupNode);
		} else if (node.type === 'text' || node.type === 'file' || node.type === 'link') {
			contentNodes.push(node);
		} else if (!supportedTypes.has(node.type)) {
			unknownTypes.add(String(node.type));
		}
	}
	for (const type of unknownTypes) {
		warnings.push({
			code: 'unknown-node-type',
			message: `Skipped unsupported node type “${type}”. The original Canvas is left untouched.`,
		});
	}

	const resolvedEdges: ResolvedEdge[] = [];
	const fallbackOrder = orderContentIndexes(contentNodes, edges, resolvedEdges, warnings);
	const orderedIndexes = applyStoredOrder(canvas, contentNodes, fallbackOrder);

	// Validate edge endpoints against the node list (including groups) for
	// useful warnings, then keep only edges whose two ends become sections.
	const allIds = new Set(nodes.map((node) => node.id));
	const contentIds = new Set(contentNodes.map((node) => node.id));
	let skippedConnections = 0;
	for (const edge of edges) {
		const missingSource = !allIds.has(edge.fromNode);
		const missingTarget = !allIds.has(edge.toNode);
		if (missingSource || missingTarget) {
			skippedConnections++;
			warnings.push({
				code: 'edge-endpoint-missing',
				message: `Skipped a connection because an endpoint does not exist (${edge.fromNode} → ${edge.toNode}).`,
			});
		} else if (
			(!contentIds.has(edge.fromNode) || !contentIds.has(edge.toNode)) &&
			includeConnections
		) {
			skippedConnections++;
			warnings.push({
				code: 'edge-incident-to-group',
				message: `A connection touching a group is kept only in lossless round-trip data (${edge.fromNode} → ${edge.toNode}).`,
			});
		}
	}

	const drafts: Array<{ index: number; node: CanvasNode; baseTitle: string; body: string }> = [];
	const usedTitles = new Map<string, number>();
	for (const index of orderedIndexes) {
		const node = contentNodes[index]!;
		let body = '';
		let baseTitle = 'Untitled';
		if (node.type === 'text') {
			const presentation = deriveTextNodePresentation(stringValue(node.text));
			baseTitle = presentation.title;
			body = presentation.body;
		} else if (node.type === 'file') {
			baseTitle = deriveFileNodeTitle(stringValue(node.file));
			const file = stringValue(node.file);
			const subpath = stringValue(node.subpath).replace(/^#/, '');
			body = `![[${file}${subpath ? `#${subpath}` : ''}]]`;
		} else if (node.type === 'link') {
			const url = stringValue(node.url);
			baseTitle = deriveLinkNodeTitle(url);
			body = `<${url}>`;
		}
		drafts.push({ index, node, baseTitle: baseTitle || 'Untitled', body });

		// Reserve every heading that will appear inside a card body too. GFM
		// anchors are allocated globally, and Obsidian resolves a heading link
		// by text, so node titles must not collide with a body heading.
		for (const child of parseMarkdown(body).children) {
			if (isHeading(child)) {
				usedTitles.set(headingText(child).toLocaleLowerCase(), 1);
			}
		}
	}

	const preparedByIndex = new Map<number, PreparedNode>();
	const orderedNodes: PreparedNode[] = [];
	for (const draft of drafts) {
		const title = makeTitleUnique(draft.baseTitle, usedTitles);
		const item: PreparedNode = {
			index: orderedNodes.length,
			node: draft.node,
			title,
			body: draft.body,
			slug: '',
		};
		preparedByIndex.set(draft.index, item);
		orderedNodes.push(item);
	}

	// Build the heading skeleton first so GitHub-compatible fragment ids are
	// allocated in the same order as the final headings. Body headings can
	// affect duplicate anchors, so they must be part of this pass.
	const titleText = normalizeNewlines(options.documentTitle ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	const repeatsSectionTitle =
		titleText.length > 0 &&
		orderedNodes.some((item) => titleKey(item.title) === titleKey(titleText));
	const titleLine =
		includeTitle && titleText && !repeatsSectionTitle
			? `# ${escapeInlineLiteral(titleText)}`
			: '';
	const skeletonParts: string[] = [];
	if (titleLine) skeletonParts.push(titleLine);
	for (const item of orderedNodes) {
		skeletonParts.push(
			`## ${escapeInlineLiteral(item.title)}${item.body ? `\n\n${item.body}` : ''}`,
		);
	}
	const skeleton = trimBlankLines(skeletonParts.join('\n\n'));
	const slugger = new GithubSlugger();
	let sectionCursor = 0;
	for (const child of parseMarkdown(skeleton).children) {
		if (!isHeading(child)) continue;
		const slug = slugger.slug(headingText(child));
		if (child.depth === 2 && sectionCursor < orderedNodes.length) {
			orderedNodes[sectionCursor]!.slug = slug;
			sectionCursor++;
		}
	}
	for (const item of orderedNodes) {
		if (!item.slug) item.slug = `section-${item.index + 1}`;
	}

	const outgoingLines = new Map<number, string[]>();
	let emittedConnections = 0;
	if (includeConnections) {
		for (const resolved of resolvedEdges) {
			const source = preparedByIndex.get(resolved.source);
			const target = preparedByIndex.get(resolved.target);
			if (!source || !target) continue;
			const label = normalizeNewlines(stringValue(resolved.edge.label)).replace(/\s+/g, ' ').trim();
			const line = `- → ${formatLink(target.title, target.slug)}${label ? ` — ${label}` : ''}`;
			outgoingLines.set(source.index, [...(outgoingLines.get(source.index) ?? []), line]);
			emittedConnections++;
		}
	}

	// Assign each card to the smallest group that contains it. This makes
	// nested groups unambiguous and lets the return conversion rebuild compact,
	// non-overlapping group boxes. Exact overlapping geometry is still kept by
	// lossless round-trip data.
	const groupMembers: PreparedNode[][] = groups.map(() => []);
	for (const item of orderedNodes) {
		let bestGroup = -1;
		let bestArea = Number.POSITIVE_INFINITY;
		groups.forEach((group, groupIndex) => {
			if (!centerInside(item.node, group)) return;
			const area = Math.abs(group.width * group.height);
			if (area < bestArea) {
				bestArea = area;
				bestGroup = groupIndex;
			}
		});
		if (bestGroup >= 0) groupMembers[bestGroup]!.push(item);
	}

	const groupLines: string[] = [];
	for (const [groupIndex, group] of groups.entries()) {
		const label = normalizeNewlines(stringValue(group.label)).replace(/\s+/g, ' ').trim();
		const members = groupMembers[groupIndex] ?? [];
		const lines = [`> [!canvas-group]${label ? ` ${label}` : ''}`];
		if (members.length > 0) {
			lines.push(`> ${members.map((member) => formatLink(member.title, member.slug)).join(' · ')}`);
		}
		groupLines.push(lines.join('\n'));
	}

	const parts: string[] = [];
	if (titleLine) parts.push(titleLine);
	if (groupLines.length > 0) parts.push(groupLines.join('\n\n'));
	for (const item of orderedNodes) {
		let section = `## ${escapeInlineLiteral(item.title)}`;
		if (item.body) section += `\n\n${item.body}`;
		const links = outgoingLines.get(item.index);
		if (links && links.length > 0) section += `\n\n${links.join('\n')}`;
		parts.push(section);
	}

	const markdown = parts.length > 0 ? `${trimBlankLines(parts.join('\n\n'))}\n` : '';
	if (orderedNodes.length === 0) {
		warnings.push({
			code: 'no-sections',
			message: 'No convertible text, file, or link nodes were found.',
		});
	}

	let textNodes = 0;
	let fileNodes = 0;
	let linkNodes = 0;
	for (const item of orderedNodes) {
		if (item.node.type === 'text') textNodes++;
		else if (item.node.type === 'file') fileNodes++;
		else if (item.node.type === 'link') linkNodes++;
	}
	const stats: CanvasToMarkdownStats = {
		nodes: nodes.length,
		sections: orderedNodes.length,
		textNodes,
		fileNodes,
		linkNodes,
		groups: groups.length,
		connections: emittedConnections,
		skippedConnections,
	};

	return { markdown, stats, warnings };
}
