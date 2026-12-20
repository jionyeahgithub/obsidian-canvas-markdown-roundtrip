import { describe, expect, it } from 'vitest';
import { canvasToMarkdown } from '../src/core/canvas-to-markdown';
import { validateCanvasDocument } from '../src/core/canvas-validation';
import { markdownToCanvas } from '../src/core/markdown-to-canvas';
import type { CanvasDocument, CanvasGroupNode, CanvasNode } from '../src/core/types';
import { linkEdge, textNode } from './helpers';

function roundTripCanvas(doc: CanvasDocument, name: string): {
	firstMarkdown: string;
	secondMarkdown: string;
	secondCanvas: CanvasDocument;
} {
	const first = canvasToMarkdown(doc, { documentTitle: name });
	const toCanvas = markdownToCanvas(first.markdown, { filename: name });
	const second = canvasToMarkdown(toCanvas.canvas, { documentTitle: name });
	return {
		firstMarkdown: first.markdown,
		secondMarkdown: second.markdown,
		secondCanvas: toCanvas.canvas,
	};
}

function tokenBag(text: string): string[] {
	return text
		.replace(/[#>*_`~[\]()]/g, ' ')
		.split(/\s+/)
		.map((token) => token.trim())
		.filter(Boolean);
}

describe('Canvas ↔ Markdown canonical round trip', () => {
	it('is idempotent and validates for headings, labels, duplicate titles, links and groups', () => {
		const doc: CanvasDocument = {
			nodes: [
				{
					id: 'g',
					type: 'group',
					label: 'The plan',
					x: 430,
					y: -30,
					width: 700,
					height: 260,
				},
				textNode('root', '# Plan\n\nA short paragraph.\n\n## Details\n\n- one\n- two'),
				textNode('a', 'Research', { x: 480, y: 0 }),
				textNode('b', 'Research', { x: 480, y: 140 }),
				{
					id: 'file',
					type: 'file',
					file: 'notes/brief.md',
					subpath: '#Goals',
					x: 900,
					y: 0,
					width: 300,
					height: 100,
				},
				{
					id: 'link',
					type: 'link',
					url: 'https://example.com/research?q=canvas',
					x: 900,
					y: 140,
					width: 300,
					height: 100,
				},
				textNode('outside', 'Outside', { x: 1800, y: 0 }),
			],
			edges: [
				linkEdge('e1', 'root', 'a', 'first step'),
				linkEdge('e2', 'root', 'b'),
				linkEdge('e3', 'a', 'b', 'then'),
				linkEdge('e4', 'a', 'file'),
				linkEdge('e5', 'file', 'link'),
				linkEdge('e6', 'link', 'root', 'cycle'),
				linkEdge('e7', 'root', 'a'),
			],
		};
		const { firstMarkdown, secondMarkdown, secondCanvas } = roundTripCanvas(doc, 'Plan');
		expect(secondMarkdown).toBe(firstMarkdown);
		expect(validateCanvasDocument(secondCanvas)).toEqual({ valid: true, errors: [] });
		expect(firstMarkdown).toContain('> [!canvas-group] The plan');
		expect(firstMarkdown).toContain('## Research\n');
		expect(firstMarkdown).toContain('## Research (2)\n');
		expect(firstMarkdown).toContain('![[notes/brief.md#Goals]]');
		expect(firstMarkdown).toContain('<https://example.com/research?q=canvas>');
		for (const label of ['first step', 'then', 'cycle']) {
			expect(firstMarkdown).toContain(label);
		}
	});

	it('keeps every substantive word of card text and edge labels through a round trip', () => {
		const doc: CanvasDocument = {
			nodes: [
				textNode('a', 'Alpha'),
				textNode('b', 'Beta'),
				textNode('c', 'Gamma'),
				textNode('d', 'Delta'),
			],
			edges: [
				linkEdge('e1', 'a', 'b', 'one'),
				linkEdge('e2', 'b', 'c', 'two'),
				linkEdge('e3', 'c', 'd', 'three'),
			],
		};
		const { firstMarkdown, secondMarkdown, secondCanvas } = roundTripCanvas(doc, 'Words');
		expect(secondMarkdown).toBe(firstMarkdown);
		const tokens = tokenBag(firstMarkdown);
		for (const word of ['Alpha', 'Beta', 'Gamma', 'Delta', 'one', 'two', 'three']) {
			expect(tokens).toContain(word);
		}
			const allText = secondCanvas.nodes
				.map((node) => {
					const value: unknown = node.text ?? node.label ?? '';
					return typeof value === 'string' ? value : '';
				})
				.join('\n');
		for (const word of ['Alpha', 'Beta', 'Gamma', 'Delta']) expect(allText).toContain(word);
	});

	it('round-trips card-local Markdown text exactly without a snapshot', () => {
		const texts = [
			'# H1 in a card\n\n## H2 in the same card\n\n- item one\n- item two',
			'## Existing H2 section\n\nIts body stays exactly as written.',
			'A plain label',
			'**Bold label**',
			'> quoted line\n>\n> second quote',
			'```ts\n## not a section\n- → [Fake](#fake)\n```',
			'- → [Fake](#fake)',
			'![[assets/image.png]]',
			'<https://example.com/not-a-link-node>',
			'> [!canvas-card]\n> Literal canvas-card content',
			'## Heading with **bold**\n\nBody **bold**.',
			'## Heading only',
			'line one\n\nline two',
			'',
			'## Duplicate',
			'## Duplicate',
		];
		const doc: CanvasDocument = {
			nodes: texts.map((text, index) =>
				textNode(`n${index}`, text, { x: index * 10, y: index * 5 }),
			),
			edges: [],
		};
		const first = canvasToMarkdown(doc, { documentTitle: 'Rich cards' }).markdown;
		const back = markdownToCanvas(first, { filename: 'Rich cards' }).canvas;
		const returnedTexts = back.nodes
			.filter((node) => node.type === 'text')
			.map((node) => String(node.text));
		expect(returnedTexts).toEqual(texts);
		expect(back.edges).toEqual([]);
		expect(canvasToMarkdown(back, { documentTitle: 'Rich cards' }).markdown).toBe(first);
		expect(first).toContain('> [!canvas-card]');
	});

	it('keeps file/link nodes distinct from text cards that look like embeds or autolinks', () => {
		const doc: CanvasDocument = {
			nodes: [
				textNode('embedLike', '![[assets/image.png]]'),
				textNode('linkLike', '<https://example.com>'),
				{
					id: 'image',
					type: 'file',
					file: 'assets/real.png',
					subpath: '#Layer',
					x: 0,
					y: 0,
					width: 300,
					height: 100,
				},
				{
					id: 'web',
					type: 'link',
					url: 'https://example.com/real',
					x: 0,
					y: 0,
					width: 300,
					height: 100,
				},
			],
			edges: [],
		};
		const first = canvasToMarkdown(doc).markdown;
		const back = markdownToCanvas(first).canvas;
		expect(back.nodes.map((node) => node.type)).toEqual(['text', 'text', 'file', 'link']);
		expect(back.nodes[0]).toMatchObject({ text: '![[assets/image.png]]' });
		expect(back.nodes[1]).toMatchObject({ text: '<https://example.com>' });
		expect(back.nodes[2]).toMatchObject({ file: 'assets/real.png', subpath: '#Layer' });
		expect(back.nodes[3]).toMatchObject({ url: 'https://example.com/real' });
	});

	it('canonicalizes arbitrary Markdown into a fixed point', () => {
		const markdown = [
			'# A title that differs from the file name',
			'',
			'Opening words.',
			'',
			'## First (with *emphasis*)',
			'',
			'Body with **bold** text and a [link](https://example.com).',
			'',
			'### Child',
			'',
			'- item one',
			'- item two',
			'',
			'## Second',
			'',
			'```js',
			'## not a heading',
			'```',
			'',
		].join('\n');
		const firstCanvas = markdownToCanvas(markdown, { filename: 'notes' });
		const firstMarkdown = canvasToMarkdown(firstCanvas.canvas, { documentTitle: 'notes' }).markdown;
		const secondCanvas = markdownToCanvas(firstMarkdown, { filename: 'notes' });
		const secondMarkdown = canvasToMarkdown(secondCanvas.canvas, { documentTitle: 'notes' }).markdown;
		expect(secondMarkdown).toBe(firstMarkdown);
		expect(validateCanvasDocument(secondCanvas.canvas).valid).toBe(true);
	});

	it('keeps source section order when a connection points backwards', () => {
		const markdown = [
			'# Field Notes',
			'',
			'## First idea',
			'',
			'This comes first.',
			'',
			'## Second idea',
			'',
			'This links back to the first.',
			'',
			'- → [First idea](#first-idea) — back',
			'',
		].join('\n');
		const canvas1 = markdownToCanvas(markdown, { filename: 'field-notes' }).canvas;
		const afterFirst = canvasToMarkdown(canvas1, { documentTitle: 'field-notes' }).markdown;
		expect(afterFirst.indexOf('## First idea')).toBeLessThan(
			afterFirst.indexOf('## Second idea'),
		);
		const canvas2 = markdownToCanvas(afterFirst, { filename: 'field-notes' }).canvas;
		const afterSecond = canvasToMarkdown(canvas2, { documentTitle: 'field-notes' }).markdown;
		expect(afterSecond).toBe(afterFirst);
		expect(afterFirst).toContain('- → [First idea](#first-idea) — back');
	});

	it('handles a deterministic corpus of randomized maps without overlap, invalid data or drift', () => {
		for (let seed = 1; seed <= 60; seed++) {
			let state = seed * 2654435761;
			const random = (): number => {
				state = (state * 1664525 + 1013904223) >>> 0;
				return state / 0x1_0000_0000;
			};
			const count = 2 + Math.floor(random() * 22);
			const labels = [
				'Alpha',
				'Beta',
				'Research',
				'Notes',
				'C++ ideas',
				'[bracket] label',
				'*literal* stars',
				'A longer paragraph that explains the idea, with enough words to wrap across lines.',
				'中文主题',
				'重复',
			];
			const nodes: CanvasNode[] = [];
			for (let index = 0; index < count; index++) {
				const label = labels[Math.floor(random() * labels.length)] ?? 'Alpha';
				const text = index > 0 && random() < 0.22 ? `# ${label}\n\nBody for ${index}.` : label;
				nodes.push({ ...textNode(`n${index}`, text), x: index * 20, y: index * 7 });
			}
			const edges: CanvasDocument['edges'] = [];
			let edgeIndex = 0;
			for (let index = 1; index < count; index++) {
				if (random() < 0.82) {
					const source = Math.floor(random() * index);
					edges.push({
						id: `e${edgeIndex++}`,
						fromNode: `n${source}`,
						toNode: `n${index}`,
						...(random() < 0.3 ? { label: `edge ${index}` } : {}),
					});
				}
				if (random() < 0.18) {
					const target = Math.floor(random() * count);
					edges.push({ id: `e${edgeIndex++}`, fromNode: `n${index}`, toNode: `n${target}` });
				}
			}
			const groupSize = 1 + Math.floor(random() * 4);
			const groupMembers: CanvasNode[] = nodes.slice(0, groupSize);
			const minX = Math.min(...groupMembers.map((node) => node.x)) - 20;
			const minY = Math.min(...groupMembers.map((node) => node.y)) - 20;
			const maxX = Math.max(...groupMembers.map((node) => node.x + node.width)) + 20;
			const maxY = Math.max(...groupMembers.map((node) => node.y + node.height)) + 20;
			const group: CanvasGroupNode = {
				id: 'group',
				type: 'group',
				label: seed % 3 === 0 ? '' : `Group ${seed}`,
				x: minX,
				y: minY,
				width: maxX - minX,
				height: maxY - minY,
			};
			const doc: CanvasDocument = { nodes: [group, ...nodes], edges };
			const { firstMarkdown, secondMarkdown, secondCanvas } = roundTripCanvas(doc, `Seed ${seed}`);
			expect(secondMarkdown, `seed ${seed}`).toBe(firstMarkdown);
			expect(validateCanvasDocument(secondCanvas), `seed ${seed}`).toEqual({ valid: true, errors: [] });
			expect(
				secondCanvas.nodes
					.filter((node) => node.type === 'text')
					.map((node) => String(node.text))
					.sort(),
				`seed ${seed} preserves every text payload exactly`,
			).toEqual(
				doc.nodes
					.filter((node) => node.type === 'text')
					.map((node) => String(node.text))
					.sort(),
			);
			const contentNodes = secondCanvas.nodes.filter((node) => node.type !== 'group');
			for (let a = 0; a < contentNodes.length; a++) {
				for (let b = a + 1; b < contentNodes.length; b++) {
					const left = contentNodes[a]!;
					const right = contentNodes[b]!;
					const overlaps =
						left.x < right.x + right.width &&
						left.x + left.width > right.x &&
						left.y < right.y + right.height &&
						left.y + left.height > right.y;
					expect(overlaps, `seed ${seed}: nodes ${a} and ${b} overlap`).toBe(false);
				}
			}
		}
	});
});
