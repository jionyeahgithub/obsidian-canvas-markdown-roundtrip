import type { CanvasEdge, CanvasNode } from '../src/core/types';

let nextId = 1;

export function resetIds(): void {
	nextId = 1;
}

export function canvasNode(
	type: 'text' | 'file' | 'link' | 'group',
	content: string,
	partial: Partial<CanvasNode> = {},
): CanvasNode {
	const index = nextId++;
	const base = {
		id: `n${index}`,
		type,
		x: index * 500,
		y: 0,
		width: 300,
		height: 120,
		...(partial as object),
	} as CanvasNode;
	if (type === 'text') return { ...base, text: content };
	if (type === 'file') return { ...base, file: content };
	if (type === 'link') return { ...base, url: content };
	return { ...base, label: content };
}

export function canvasEdge(
	fromNode: string,
	toNode: string,
	partial: Partial<CanvasEdge> = {},
): CanvasEdge {
	return {
		id: `e${nextId++}`,
		fromNode,
		toNode,
		...partial,
	};
}

export function textNode(id: string, text: string, extra: Partial<CanvasNode> = {}): CanvasNode {
	return {
		id,
		type: 'text',
		text,
		x: 0,
		y: 0,
		width: 300,
		height: 100,
		...extra,
	};
}

export function linkEdge(id: string, fromNode: string, toNode: string, label?: string): CanvasEdge {
	return { id, fromNode, toNode, ...(label ? { label } : {}) };
}
