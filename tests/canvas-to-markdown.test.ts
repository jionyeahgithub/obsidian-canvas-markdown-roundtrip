import { describe, expect, it } from 'vitest';
import { canvasToMarkdown } from '../src/core/canvas-to-markdown';
import { markdownToCanvas } from '../src/core/markdown-to-canvas';
import type { CanvasDocument } from '../src/core/types';
import { linkEdge, textNode } from './helpers';

describe('canvasToMarkdown', () => {
	it('turns a linked map into readable sections and fragment links', () => {
		const doc: CanvasDocument = {
			nodes: [
				textNode('idea', '# Product\n\nA calm place for ideas.'),
				textNode('research', 'Research'),
				textNode('design', '## Design\n\nMake it obvious.'),
			],
			edges: [
				linkEdge('e1', 'idea', 'research', 'starts with'),
				linkEdge('e2', 'idea', 'design'),
			],
		};

		const result = canvasToMarkdown(doc, { documentTitle: 'Product' });
		expect(result.markdown).toBe(
			[
				'## Product',
				'',
				'> [!canvas-card]',
				'> # Product',
				'>',
				'> A calm place for ideas.',
				'',
				'- → [Research](#research) — starts with',
				'- → [Design](#design)',
				'',
				'## Research',
				'',
				'## Design',
				'',
				'Make it obvious.',
				'',
			].join('\n'),
		);
		expect(result.stats).toMatchObject({ sections: 3, connections: 2, groups: 0 });
		expect(result.warnings).toEqual([]);
	});

	it('does not repeat a document title that is already the first section title', () => {
		const doc: CanvasDocument = {
			nodes: [textNode('root', 'Product'), textNode('child', 'Research')],
			edges: [linkEdge('e1', 'root', 'child')],
		};
		const result = canvasToMarkdown(doc, { documentTitle: 'Product' });
		expect(result.markdown.startsWith('## Product\n')).toBe(true);
		expect(result.markdown.startsWith('# Product\n')).toBe(false);
	});

	it('keeps the original order following outgoing edges, not visual x/y', () => {
		const doc: CanvasDocument = {
			nodes: [
				textNode('leaf', 'Leaf', { x: 900, y: 0 }),
				textNode('root', 'Root', { x: 0, y: 0 }),
				textNode('middle', 'Middle', { x: 450, y: 0 }),
			],
			edges: [linkEdge('e1', 'root', 'middle'), linkEdge('e2', 'middle', 'leaf')],
		};
		const markdown = canvasToMarkdown(doc, { documentTitle: 'Chain' }).markdown;
		expect(markdown.indexOf('## Root')).toBeLessThan(markdown.indexOf('## Middle'));
		expect(markdown.indexOf('## Middle')).toBeLessThan(markdown.indexOf('## Leaf'));
	});

	it('keeps card-internal Markdown inside canvas-card callouts without shifting headings', () => {
		const sourceText =
			'# Main title\n\nIntro.\n\n## Sub section\n\nText.\n\n### Deep\n\nEnd.';
		const doc: CanvasDocument = {
			nodes: [textNode('a', sourceText)],
			edges: [],
		};
		const markdown = canvasToMarkdown(doc).markdown;
		expect(markdown).toContain(
			'## Main title\n\n> [!canvas-card]\n> # Main title\n>\n> Intro.\n>\n> ## Sub section\n>\n> Text.\n>\n> ### Deep\n>\n> End.',
		);
		expect(markdown.match(/^## /gm)).toHaveLength(1);
		const returned = markdownToCanvas(markdown).canvas.nodes[0];
		expect(returned).toMatchObject({ type: 'text', text: sourceText });
	});

	it('makes duplicate titles unambiguous and links by their new anchors', () => {
		const doc: CanvasDocument = {
			nodes: [
				textNode('root', 'Root'),
				textNode('a', 'Notes'),
				textNode('b', 'Notes'),
				textNode('c', 'Notes'),
			],
			edges: [
				linkEdge('e1', 'root', 'a'),
				linkEdge('e2', 'root', 'b'),
				linkEdge('e3', 'a', 'c'),
			],
		};
		const markdown = canvasToMarkdown(doc).markdown;
		expect(markdown).toContain('## Notes\n');
		expect(markdown).toContain('## Notes (2)\n');
		expect(markdown).toContain('## Notes (3)\n');
		expect(markdown).toContain('[Notes (2)](#notes-2)');
		expect(markdown).toContain('[Notes (3)](#notes-3)');
	});

	it('uses a short natural heading for long prose and keeps every word in the body', () => {
		const paragraph =
			'购物新体验：我希望你打开浏览器，找到一个合适的家具产品。客厅真皮沙发，要求黑色。';
		const result = canvasToMarkdown({
			nodes: [textNode('a', paragraph)],
			edges: [],
		});
		expect(result.markdown).toContain('## 购物新体验\n');
		expect(result.markdown).not.toContain(`## ${paragraph}`);
		expect(result.markdown).toContain(paragraph);
	});

	it('renders file nodes as embeds and link nodes as autolinks', () => {
		const doc: CanvasDocument = {
			nodes: [
				{ id: 'file', type: 'file', file: 'assets/diagram.png', x: 0, y: 0, width: 300, height: 120 },
				{
					id: 'link',
					type: 'link',
					url: 'https://example.com/docs',
					x: 500,
					y: 0,
					width: 300,
					height: 120,
				},
			],
			edges: [],
		};
		const markdown = canvasToMarkdown(doc).markdown;
		expect(markdown).toContain(
			'## diagram.png\n\n> [!canvas-file]\n> ![[assets/diagram.png]]',
		);
		expect(markdown).toContain(
			'## example.com\n\n> [!canvas-link]\n> <https://example.com/docs>',
		);
	});

	it('renders a group as a clean callout with links to its members', () => {
		const doc: CanvasDocument = {
			nodes: [
				{ id: 'group', type: 'group', label: 'Research', x: -20, y: -20, width: 700, height: 200 },
				textNode('a', 'Alpha', { x: 0, y: 0 }),
				textNode('b', 'Beta', { x: 400, y: 0 }),
				textNode('c', 'Outside', { x: 2000, y: 0 }),
			],
			edges: [],
		};
		const markdown = canvasToMarkdown(doc).markdown;
		expect(markdown).toContain('> [!canvas-group] Research\n> [Alpha](#alpha) · [Beta](#beta)');
		expect(markdown).not.toContain('[Outside](#outside) ·');
	});

	it('honours options for title, edges, and nested heading safety', () => {
		const doc: CanvasDocument = {
			nodes: [textNode('a', 'A'), textNode('b', 'B')],
			edges: [linkEdge('e1', 'a', 'b', 'next')],
		};
		const markdown = canvasToMarkdown(doc, {
			documentTitle: 'Hidden',
			includeDocumentTitle: false,
			includeConnections: false,
		}).markdown;
		expect(markdown).toBe('## A\n\n## B\n');
	});

	it('preserves pipe characters in code tables and does not treat code comments as metadata', () => {
		const code = '```md\n## not a section\n<!-- not metadata -->\n```';
		const markdown = canvasToMarkdown({ nodes: [textNode('a', code)], edges: [] }).markdown;
		expect(markdown).toContain('## Code (md)\n\n> [!canvas-card]\n> ```md\n> ## not a section');
		expect(markdown).toContain('> <!-- not metadata -->');
	});

	it('warns instead of silently discarding unsupported or dangling relationships', () => {
		const doc = {
			nodes: [
				textNode('a', 'Alpha'),
				textNode('b', 'Beta'),
				{ id: 'custom', type: 'custom-widget', x: 0, y: 0, width: 100, height: 100 },
			],
			edges: [
				linkEdge('e1', 'a', 'missing'),
				linkEdge('e2', 'a', 'custom'),
				linkEdge('e3', 'a', 'b'),
			],
		} as unknown as CanvasDocument;
		const result = canvasToMarkdown(doc);
		expect(result.markdown).toContain('→ [Beta](#beta)');
		expect(result.warnings.map((warning) => warning.code)).toEqual(
			expect.arrayContaining(['unknown-node-type', 'edge-endpoint-missing']),
		);
		expect(result.stats.skippedConnections).toBe(2);
	});

	it('supports empty text and an empty canvas without producing junk', () => {
		expect(canvasToMarkdown({ nodes: [textNode('empty', '')], edges: [] }).markdown).toBe(
			'## Untitled\n\n> [!canvas-card]\n',
		);
		const empty = canvasToMarkdown({ nodes: [], edges: [] }, { documentTitle: 'Empty' });
		expect(empty.markdown).toBe('# Empty\n');
		expect(empty.warnings.map((warning) => warning.code)).toContain('no-sections');
	});
});
