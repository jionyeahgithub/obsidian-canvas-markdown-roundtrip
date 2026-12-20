import {
	DEFAULT_CARD_WIDTH,
	DEFAULT_HORIZONTAL_GAP,
	DEFAULT_MAX_GRID_COLUMNS,
	DEFAULT_VERTICAL_GAP,
} from './types';
import type {
	CanvasDocument,
	CanvasEdge,
	CanvasGroupNode,
	CanvasNode,
	CanvasSide,
	MarkdownToCanvasOptions,
} from './types';

export interface LayoutNodeInput {
	type: 'text' | 'file' | 'link';
	text?: string;
	file?: string;
	subpath?: string;
	url?: string;
}

export interface LayoutEdgeInput {
	source: number;
	target: number;
	label?: string;
}

export interface LayoutGroupInput {
	label: string;
	members: number[];
}

interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

interface ArrangeItem {
	key: number;
	width: number;
	height: number;
}

interface Arrangement {
	rects: Map<number, Rect>;
	width: number;
	height: number;
}

const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/u;
const GROUP_PADDING = 32;
const GROUP_LABEL_SPACE = 22;

function approximateVisualWidth(text: string): number {
	let width = 0;
	for (const char of text) {
		if (char === '\t') width += 4;
		else if (CJK.test(char)) width += 2;
		else width += 1;
	}
	return width;
}

function estimateHeight(node: LayoutNodeInput, width: number): number {
	const source =
		node.type === 'text'
			? (node.text ?? '')
			: node.type === 'file'
				? (node.file ?? '')
				: (node.url ?? '');
	const usableUnits = Math.max(20, (width - 52) / 8.2);
	let height = 44;
	let inCode = false;
	for (const rawLine of source.split('\n')) {
		const trimmed = rawLine.trim();
		if (!trimmed) {
			height += 12;
			continue;
		}
		if (/^(```|~~~)/.test(trimmed)) {
			inCode = !inCode;
			height += 8;
			continue;
		}
		const display = trimmed
			.replace(/^#{1,6}\s+/, '')
			.replace(/^>\s?/, '')
			.replace(/^[-*+]\s+/, '')
			.replace(/^\d+[.)]\s+/, '')
			.replace(/[*_`~]/g, '');
		const units = approximateVisualWidth(display);
		const lineCount = Math.max(1, Math.ceil(units / usableUnits));
		if (inCode) height += lineCount * 22 + 2;
		else if (/^#{1,3}\s+/.test(trimmed)) height += lineCount * 32 + 12;
		else height += lineCount * 25 + 8;
	}
	return Math.max(92, Math.min(760, Math.round(height + 18)));
}

function buildNode(input: LayoutNodeInput, id: string, rect: Rect): CanvasNode {
	const common = {
		id,
		...rect,
	};
	if (input.type === 'text') {
		return { ...common, type: 'text', text: input.text ?? '' };
	}
	if (input.type === 'file') {
		return {
			...common,
			type: 'file',
			file: input.file ?? '',
			...(input.subpath ? { subpath: input.subpath } : {}),
		};
	}
	return { ...common, type: 'link', url: input.url ?? '' };
}

function oppositeSides(
	source: Rect,
	target: Rect,
): { fromSide: CanvasSide; toSide: CanvasSide } | null {
	if (target.x >= source.x + source.width) return { fromSide: 'right', toSide: 'left' };
	if (target.x + target.width <= source.x) return { fromSide: 'left', toSide: 'right' };
	if (target.y >= source.y + source.height) return { fromSide: 'bottom', toSide: 'top' };
	if (target.y + target.height <= source.y) return { fromSide: 'top', toSide: 'bottom' };
	return null;
}

function nodeId(index: number): string {
	return `n${(index + 1).toString(16).padStart(15, '0')}`;
}

function groupId(index: number): string {
	return `g${(index + 1).toString(16).padStart(15, '0')}`;
}

function edgeId(index: number): string {
	return `e${(index + 1).toString(16).padStart(15, '0')}`;
}

function roundRect(rect: Rect): Rect {
	return {
		x: Math.round(rect.x),
		y: Math.round(rect.y),
		width: Math.round(rect.width),
		height: Math.round(rect.height),
	};
}

/**
 * Arrange rectangular items from left to right according to directed links.
 * Items with no links are packed into a compact grid below the linked map.
 */
function arrangeItems(
	items: ArrangeItem[],
	pairs: Array<[number, number]>,
	gapX: number,
	gapY: number,
	maxColumns: number,
): Arrangement {
	if (items.length === 0) return { rects: new Map(), width: 0, height: 0 };
	const byKey = new Map(items.map((item) => [item.key, item]));
	const rects = new Map<number, Rect>();
	const validPairs = pairs.filter(
		([source, target]) => source !== target && byKey.has(source) && byKey.has(target),
	);

	if (validPairs.length === 0) {
		const columns = Math.min(maxColumns, Math.max(1, Math.ceil(Math.sqrt(items.length))));
		const columnWidths = new Array<number>(columns).fill(0);
		items.forEach((item, index) => {
			const column = index % columns;
			columnWidths[column] = Math.max(columnWidths[column] ?? 0, item.width);
		});
		const columnX: number[] = [];
		let nextColumnX = 0;
		for (let column = 0; column < columns; column++) {
			columnX.push(nextColumnX);
			nextColumnX += (columnWidths[column] ?? 0) + gapX;
		}
		let y = 0;
		for (let rowStart = 0; rowStart < items.length; rowStart += columns) {
			let rowHeight = 0;
			for (let col = 0; col < columns && rowStart + col < items.length; col++) {
				const item = items[rowStart + col]!;
				rects.set(item.key, { x: columnX[col] ?? 0, y, width: item.width, height: item.height });
				rowHeight = Math.max(rowHeight, item.height);
			}
			y += rowHeight + gapY;
		}
	} else {
		const adjacency = new Map<number, Set<number>>();
		for (const item of items) adjacency.set(item.key, new Set<number>());
		for (const [source, target] of validPairs) {
			adjacency.get(source)!.add(target);
			adjacency.get(target)!.add(source);
		}

		const seen = new Set<number>();
		const components: number[][] = [];
		const isolated: number[] = [];
		for (const item of items) {
			if (seen.has(item.key)) continue;
			if (adjacency.get(item.key)!.size === 0) {
				seen.add(item.key);
				isolated.push(item.key);
				continue;
			}
			const component: number[] = [];
			const stack = [item.key];
			seen.add(item.key);
			while (stack.length > 0) {
				const current = stack.pop()!;
				component.push(current);
				for (const neighbour of adjacency.get(current)!) {
					if (seen.has(neighbour)) continue;
					seen.add(neighbour);
					stack.push(neighbour);
				}
			}
			component.sort((a, b) => a - b);
			components.push(component);
		}

		let cursorY = 0;
		for (const component of components) {
			const componentSet = new Set(component);
			const indegree = new Map<number, number>(component.map((key) => [key, 0]));
			for (const [source, target] of validPairs) {
				if (!componentSet.has(source) || !componentSet.has(target)) continue;
				indegree.set(target, (indegree.get(target) ?? 0) + 1);
			}
			let roots = component.filter((key) => (indegree.get(key) ?? 0) === 0);
			if (roots.length === 0) roots = [component[0]!];
			roots.sort((a, b) => a - b);

			const depth = new Map<number, number>();
			const queue: number[] = [];
			for (const root of roots) {
				if (depth.has(root)) continue;
				depth.set(root, 0);
				queue.push(root);
			}
			for (let cursor = 0; cursor < queue.length; cursor++) {
				const current = queue[cursor]!;
				const currentDepth = depth.get(current) ?? 0;
				const neighbours = [...adjacency.get(current)!]
					.filter((key) => componentSet.has(key))
					.sort((a, b) => a - b);
				for (const neighbour of neighbours) {
					if (depth.has(neighbour)) continue;
					depth.set(neighbour, currentDepth + 1);
					queue.push(neighbour);
				}
			}

			const layers = new Map<number, number[]>();
			for (const key of component) {
				const layer = depth.get(key) ?? 0;
				layers.set(layer, [...(layers.get(layer) ?? []), key]);
			}
			const layerNumbers = [...layers.keys()].sort((a, b) => a - b);
			const orderPosition = new Map<number, number>();
			for (const layerNumber of layerNumbers) {
				const layerKeys = layers.get(layerNumber)!;
				if (layerNumber === 0) {
					layerKeys.sort((a, b) => a - b);
				} else {
					const score = new Map<number, number>();
					for (const key of layerKeys) {
						const priorNeighbours = [...adjacency.get(key)!]
							.filter((neighbour) => (depth.get(neighbour) ?? layerNumber) < layerNumber)
							.map((neighbour) => orderPosition.get(neighbour))
							.filter((value): value is number => value !== undefined);
						score.set(
							key,
							priorNeighbours.length > 0
								? priorNeighbours.reduce((sum, value) => sum + value, 0) /
										priorNeighbours.length
								: Number.POSITIVE_INFINITY,
						);
					}
					layerKeys.sort(
						(a, b) =>
							(score.get(a) ?? Number.POSITIVE_INFINITY) -
								(score.get(b) ?? Number.POSITIVE_INFINITY) || a - b,
					);
				}
				layerKeys.forEach((key, position) => orderPosition.set(key, position));
			}

			const layerX = new Map<number, number>();
			let nextX = 0;
			for (const layerNumber of layerNumbers) {
				layerX.set(layerNumber, nextX);
				const widest = Math.max(
					...layers.get(layerNumber)!.map((key) => byKey.get(key)!.width),
				);
				nextX += widest + gapX;
			}

			let minY = Number.POSITIVE_INFINITY;
			let maxY = Number.NEGATIVE_INFINITY;
			const local = new Map<number, Rect>();
			for (const layerNumber of layerNumbers) {
				const layerKeys = layers.get(layerNumber)!;
				const layerHeight =
					layerKeys.reduce((sum, key) => sum + byKey.get(key)!.height, 0) +
					gapY * Math.max(0, layerKeys.length - 1);
				let y = -layerHeight / 2;
				for (const key of layerKeys) {
					const item = byKey.get(key)!;
					const rect: Rect = {
						x: layerX.get(layerNumber)!,
						y,
						width: item.width,
						height: item.height,
					};
					local.set(key, rect);
					minY = Math.min(minY, rect.y);
					maxY = Math.max(maxY, rect.y + rect.height);
					y += item.height + gapY;
				}
			}
			const shiftY = cursorY - minY;
			for (const key of component) {
				const rect = local.get(key)!;
				rects.set(key, { ...rect, y: rect.y + shiftY });
			}
			cursorY += Math.round(maxY - minY) + gapY * 2;
		}

		if (isolated.length > 0) {
			const columns = Math.min(maxColumns, Math.max(1, Math.ceil(Math.sqrt(isolated.length))));
			const columnWidths = new Array<number>(columns).fill(0);
			isolated.forEach((key, index) => {
				const column = index % columns;
				columnWidths[column] = Math.max(columnWidths[column] ?? 0, byKey.get(key)!.width);
			});
			const columnX: number[] = [];
			let nextColumnX = 0;
			for (let column = 0; column < columns; column++) {
				columnX.push(nextColumnX);
				nextColumnX += (columnWidths[column] ?? 0) + gapX;
			}
			for (let start = 0; start < isolated.length; start += columns) {
				let rowHeight = 0;
				for (let col = 0; col < columns && start + col < isolated.length; col++) {
					const key = isolated[start + col]!;
					const item = byKey.get(key)!;
					rects.set(key, {
						x: columnX[col] ?? 0,
						y: cursorY,
						width: item.width,
						height: item.height,
					});
					rowHeight = Math.max(rowHeight, item.height);
				}
				cursorY += rowHeight + gapY;
			}
		}
	}

	const minX = Math.min(...[...rects.values()].map((rect) => rect.x));
	const minY = Math.min(...[...rects.values()].map((rect) => rect.y));
	for (const rect of rects.values()) {
		rect.x = Math.round(rect.x - minX);
		rect.y = Math.round(rect.y - minY);
	}
	const width = Math.max(0, ...[...rects.values()].map((rect) => rect.x + rect.width));
	const height = Math.max(0, ...[...rects.values()].map((rect) => rect.y + rect.height));
	return { rects, width, height };
}

/**
 * Deterministic, group-aware layered layout:
 * - non-grouped cards follow directed links from left to right;
 * - each group is laid out as one compact cluster, so its box only encloses
 *   its own members when the document is converted again;
 * - disconnected cards are packed into a compact grid below the map.
 */
export function layoutCanvas(
	content: LayoutNodeInput[],
	edges: LayoutEdgeInput[],
	groups: LayoutGroupInput[],
	options: MarkdownToCanvasOptions = {},
): CanvasDocument {
	const width = Math.max(240, Math.round(options.cardWidth ?? DEFAULT_CARD_WIDTH));
	const gapX = Math.max(24, Math.round(options.horizontalGap ?? DEFAULT_HORIZONTAL_GAP));
	const gapY = Math.max(16, Math.round(options.verticalGap ?? DEFAULT_VERTICAL_GAP));
	const maxColumns = Math.max(1, Math.round(options.maxGridColumns ?? DEFAULT_MAX_GRID_COLUMNS));
	const heights = content.map((node) => estimateHeight(node, width));
	const validEdges = edges.filter(
		(edge) =>
			edge.source >= 0 &&
			edge.source < content.length &&
			edge.target >= 0 &&
			edge.target < content.length,
	);

	// Each node is treated as a member of the first group that lists it. This
	// keeps the compact group clusters disjoint even if hand-written callouts
	// overlap. Exact group geometry is restored by the lossless sidecar.
	const owner = new Array<number>(content.length).fill(-1);
	groups.forEach((group, groupIndex) => {
		for (const member of group.members) {
			if (member >= 0 && member < content.length && owner[member] === -1) {
				owner[member] = groupIndex;
			}
		}
	});

	const positions: Rect[] = content.map(() => ({ x: 0, y: 0, width, height: 0 }));
	content.forEach((_, index) => {
		positions[index]!.height = heights[index]!;
	});

	const topItems: ArrangeItem[] = [];
	const topItemOfNode = new Array<number>(content.length).fill(-1);
	const groupRects = new Map<number, Rect>();

	groups.forEach((group, groupIndex) => {
		const members = group.members.filter((member) => owner[member] === groupIndex);
		if (members.length === 0) return;
		const memberSet = new Set(members);
		const innerItems: ArrangeItem[] = members.map((member) => ({
			key: member,
			width,
			height: heights[member]!,
		}));
		const innerPairs: Array<[number, number]> = validEdges
			.filter((edge) => memberSet.has(edge.source) && memberSet.has(edge.target))
			.map((edge) => [edge.source, edge.target]);
		const inner = arrangeItems(innerItems, innerPairs, gapX, gapY, maxColumns);
		const clusterKey = -groupIndex - 1;
		const clusterWidth = inner.width + GROUP_PADDING * 2;
		const clusterHeight = inner.height + GROUP_PADDING * 2 + GROUP_LABEL_SPACE;
		topItems.push({
			key: clusterKey,
			width: clusterWidth,
			height: clusterHeight,
		});
		for (const member of members) {
			topItemOfNode[member] = clusterKey;
			const local = inner.rects.get(member)!;
			positions[member] = {
				x: local.x + GROUP_PADDING,
				y: local.y + GROUP_PADDING + GROUP_LABEL_SPACE,
				width,
				height: heights[member]!,
			};
		}
	});

	for (let index = 0; index < content.length; index++) {
		if (owner[index] !== -1) continue;
		topItemOfNode[index] = index;
		topItems.push({
			key: index,
			width,
			height: heights[index]!,
		});
	}

	const topPairs = new Map<string, [number, number]>();
	for (const edge of validEdges) {
		const sourceItem = topItemOfNode[edge.source];
		const targetItem = topItemOfNode[edge.target];
		if (
			sourceItem === undefined ||
			targetItem === undefined ||
			sourceItem === -1 ||
			sourceItem === targetItem
		) {
			continue;
		}
		topPairs.set(`${sourceItem}:${targetItem}`, [sourceItem, targetItem]);
	}
	const topArrangement = arrangeItems(topItems, [...topPairs.values()], gapX, gapY, maxColumns);

	groups.forEach((group, groupIndex) => {
		const clusterKey = -groupIndex - 1;
		const clusterRect = topArrangement.rects.get(clusterKey);
		if (!clusterRect) return;
		groupRects.set(groupIndex, roundRect(clusterRect));
		group.members.forEach((member) => {
			if (owner[member] !== groupIndex) return;
			const local = positions[member]!;
			positions[member] = roundRect({
				x: clusterRect.x + local.x,
				y: clusterRect.y + local.y,
				width: local.width,
				height: local.height,
			});
		});
	});

	for (let index = 0; index < content.length; index++) {
		if (owner[index] !== -1) continue;
		const rect = topArrangement.rects.get(index);
		if (rect) positions[index] = roundRect(rect);
	}

	const canvasNodes: CanvasNode[] = content.map((input, index) =>
		buildNode(input, nodeId(index), positions[index]!),
	);
	const canvasEdges: CanvasEdge[] = validEdges.map((edge, index) => {
		const sourceRect = positions[edge.source]!;
		const targetRect = positions[edge.target]!;
		const sides = edge.source === edge.target ? null : oppositeSides(sourceRect, targetRect);
		const label = edge.label?.replace(/\s+/g, ' ').trim();
		return {
			id: edgeId(index),
			fromNode: nodeId(edge.source),
			...(sides ? { fromSide: sides.fromSide } : {}),
			toNode: nodeId(edge.target),
			...(sides ? { toSide: sides.toSide } : {}),
			...(label ? { label } : {}),
		};
	});

	const groupNodes: CanvasGroupNode[] = [];
	let emptyCursorY =
		Math.max(
			0,
			...positions.map((rect) => rect.y + rect.height),
			...[...groupRects.values()].map((rect) => rect.y + rect.height),
		) +
		gapY * 2;
	groups.forEach((group, groupIndex) => {
		let rect = groupRects.get(groupIndex);
		if (!rect) {
			rect = { x: 0, y: emptyCursorY, width, height: 160 };
			emptyCursorY += 160 + gapY;
		}
		groupNodes.push({
			id: groupId(groupIndex),
			type: 'group',
			...rect,
			...(group.label ? { label: group.label } : {}),
		});
	});

	// Earlier array entries render below later entries, so groups come first.
	groupNodes.sort((a, b) => b.width * b.height - a.width * a.height);
	return { nodes: [...groupNodes, ...canvasNodes], edges: canvasEdges };
}
