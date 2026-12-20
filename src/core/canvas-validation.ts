import type { CanvasDocument, CanvasNode } from './types';

export interface CanvasValidationResult {
	valid: boolean;
	errors: string[];
}

const NODE_TYPES = new Set(['text', 'file', 'link', 'group']);
const SIDES = new Set(['top', 'right', 'bottom', 'left']);
const ENDS = new Set(['none', 'arrow']);

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function hasValidRect(node: Record<string, unknown>, label: string, errors: string[]): void {
	for (const key of ['x', 'y', 'width', 'height'] as const) {
		if (!isFiniteNumber(node[key])) errors.push(`${label}.${key} must be a finite number.`);
	}
	if (isFiniteNumber(node.width) && node.width <= 0) errors.push(`${label}.width must be positive.`);
	if (isFiniteNumber(node.height) && node.height <= 0) errors.push(`${label}.height must be positive.`);
}

/** Validate the parts of JSON Canvas 1.0 that this plugin writes and reads. */
export function validateCanvasDocument(value: unknown): CanvasValidationResult {
	const errors: string[] = [];
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return { valid: false, errors: ['Canvas data must be a JSON object.'] };
	}
	const document = value as Record<string, unknown>;
	if (document.nodes !== undefined && !Array.isArray(document.nodes)) {
		errors.push('Canvas nodes must be an array.');
	}
	if (document.edges !== undefined && !Array.isArray(document.edges)) {
		errors.push('Canvas edges must be an array.');
	}
	const nodes = Array.isArray(document.nodes) ? (document.nodes as unknown[]) : [];
	const edges = Array.isArray(document.edges) ? (document.edges as unknown[]) : [];
	const nodeIds = new Set<string>();

	nodes.forEach((raw, index) => {
		const label = `nodes[${index}]`;
		if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
			errors.push(`${label} must be an object.`);
			return;
		}
		const node = raw as Record<string, unknown>;
		if (typeof node.id !== 'string' || !node.id) errors.push(`${label}.id must be a non-empty string.`);
		else if (nodeIds.has(node.id)) errors.push(`${label}.id duplicates another node id.`);
		else nodeIds.add(node.id);
		if (typeof node.type !== 'string' || !NODE_TYPES.has(node.type)) {
			errors.push(`${label}.type is not a JSON Canvas 1.0 node type.`);
		}
		hasValidRect(node, label, errors);
		if (node.color !== undefined && typeof node.color !== 'string') {
			errors.push(`${label}.color must be a string.`);
		}
		if (node.type === 'text' && typeof node.text !== 'string') {
			errors.push(`${label}.text must be a string.`);
		}
		if (node.type === 'file' && typeof node.file !== 'string') {
			errors.push(`${label}.file must be a string.`);
		}
		if (node.type === 'link' && typeof node.url !== 'string') {
			errors.push(`${label}.url must be a string.`);
		}
	});

	const edgeIds = new Set<string>();
	edges.forEach((raw, index) => {
		const label = `edges[${index}]`;
		if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
			errors.push(`${label} must be an object.`);
			return;
		}
		const edge = raw as Record<string, unknown>;
		if (typeof edge.id !== 'string' || !edge.id) errors.push(`${label}.id must be a non-empty string.`);
		else if (edgeIds.has(edge.id)) errors.push(`${label}.id duplicates another edge id.`);
		else edgeIds.add(edge.id);
		for (const side of ['fromNode', 'toNode'] as const) {
			if (typeof edge[side] !== 'string') {
				errors.push(`${label}.${side} must be a string.`);
			} else if (!nodeIds.has(edge[side])) {
				errors.push(`${label}.${side} refers to a missing node.`);
			}
		}
		for (const side of ['fromSide', 'toSide'] as const) {
			if (edge[side] !== undefined && (typeof edge[side] !== 'string' || !SIDES.has(edge[side]))) {
				errors.push(`${label}.${side} is not a valid Canvas side.`);
			}
		}
		for (const end of ['fromEnd', 'toEnd'] as const) {
			if (edge[end] !== undefined && (typeof edge[end] !== 'string' || !ENDS.has(edge[end]))) {
				errors.push(`${label}.${end} is not a valid Canvas edge end.`);
			}
		}
		if (edge.label !== undefined && typeof edge.label !== 'string') {
			errors.push(`${label}.label must be a string.`);
		}
	});

	return { valid: errors.length === 0, errors };
}

export function parseCanvasText(text: string): {
	canvas: CanvasDocument | null;
	errors: string[];
} {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch (error) {
		return {
			canvas: null,
			errors: [`The Canvas file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`],
		};
	}
	const validation = validateCanvasDocument(value);
	if (!validation.valid) return { canvas: null, errors: validation.errors };
	const record = value as Record<string, unknown>;
	const nodes = (record.nodes ?? []) as CanvasNode[];
	return {
		canvas: {
			...record,
			nodes,
			edges: (record.edges ?? []) as CanvasDocument['edges'],
		},
		errors: [],
	};
}
