import { describe, expect, it } from 'vitest';
import { layoutCanvas } from '../src/core/layout';
import { parseCanvasText, validateCanvasDocument } from '../src/core/canvas-validation';

describe('layoutCanvas', () => {
	it('uses a compact reading-order grid when there are no connections', () => {
		const canvas = layoutCanvas(
			Array.from({ length: 5 }, (_, index) => ({ type: 'text' as const, text: `Node ${index}` })),
			[],
			[],
			{ cardWidth: 300, horizontalGap: 50, verticalGap: 30, maxGridColumns: 3 },
		);
		const nodes = canvas.nodes;
		expect(nodes).toHaveLength(5);
		expect(nodes.map((node) => node.x)).toEqual([0, 350, 700, 0, 350]);
		expect(nodes[0]!.y).toBe(nodes[1]!.y);
		expect(nodes[0]!.y).toBeLessThan(nodes[3]!.y);
		expect(nodes[0]!.x).toBeLessThan(nodes[1]!.x);
	});

	it('lays out a chain from left to right and keeps nodes from overlapping', () => {
		const canvas = layoutCanvas(
			['A', 'B', 'C'].map((text) => ({ type: 'text' as const, text })),
			[
				{ source: 0, target: 1 },
				{ source: 1, target: 2 },
			],
			[],
		);
		expect(canvas.nodes[0]!.x).toBeLessThan(canvas.nodes[1]!.x);
		expect(canvas.nodes[1]!.x).toBeLessThan(canvas.nodes[2]!.x);
		expect(canvas.edges[0]?.fromSide).toBe('right');
		expect(canvas.edges[0]?.toSide).toBe('left');
	});

	it('coalesces group members into a compact box that excludes outsiders', () => {
		const canvas = layoutCanvas(
			[
				{ type: 'text', text: 'Alpha' },
				{ type: 'text', text: 'Beta' },
				{ type: 'text', text: 'Gamma' },
				{ type: 'text', text: 'Outside' },
			],
			[
				{ source: 0, target: 2 },
				{ source: 2, target: 3 },
			],
			[{ label: 'Pair', members: [0, 1] }],
		);
		const group = canvas.nodes.find((node) => node.type === 'group')!;
		const inside = canvas.nodes
			.filter((node) => node.type === 'text')
			.filter((node) => {
				const cx = node.x + node.width / 2;
				const cy = node.y + node.height / 2;
				return (
					cx >= group.x &&
					cx <= group.x + group.width &&
					cy >= group.y &&
					cy <= group.y + group.height
				);
			})
			.map((node) => String(node.text));
		expect(inside.sort()).toEqual(['Alpha', 'Beta']);
	});

	it('keeps deterministic ids, integer geometry, and valid edge endpoints', () => {
		const first = layoutCanvas(
			[{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }],
			[{ source: 0, target: 1, label: 'next' }],
			[],
		);
		const second = layoutCanvas(
			[{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }],
			[{ source: 0, target: 1, label: 'next' }],
			[],
		);
		expect(first).toEqual(second);
		expect(validateCanvasDocument(first)).toEqual({ valid: true, errors: [] });
		for (const node of first.nodes) {
			for (const key of ['x', 'y', 'width', 'height'] as const) {
				expect(Number.isInteger(node[key])).toBe(true);
			}
		}
	});

	it('does not divide by zero for an empty document', () => {
		expect(layoutCanvas([], [], [])).toEqual({ nodes: [], edges: [] });
	});
});

describe('validateCanvasDocument / parseCanvasText', () => {
	it('accepts a minimal spec-valid document with optional arrays omitted', () => {
		expect(validateCanvasDocument({})).toEqual({ valid: true, errors: [] });
		expect(parseCanvasText('{}')).toEqual({
			canvas: { nodes: [], edges: [] },
			errors: [],
		});
	});

	it('reports invalid JSON and actionable validation errors', () => {
		expect(parseCanvasText('{not json').canvas).toBeNull();
		expect(parseCanvasText('{not json').errors[0]).toContain('not valid JSON');
		const result = validateCanvasDocument({
			nodes: [
				{ id: 'a', type: 'text', text: 'x', x: 0, y: 0, width: 100, height: 100 },
				{ id: 'a', type: 'link', url: 'https://example.com', x: 0, y: 0, width: 100, height: 0 },
			],
			edges: [{ id: 'e', fromNode: 'missing', toNode: 'a', fromSide: 'north' }],
		});
		expect(result.valid).toBe(false);
		expect(result.errors.join('\n')).toContain('duplicates another node id');
		expect(result.errors.join('\n')).toContain('height must be positive');
		expect(result.errors.join('\n')).toContain('refers to a missing node');
		expect(result.errors.join('\n')).toContain('not a valid Canvas side');
	});
});
