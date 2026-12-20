import { describe, expect, it } from 'vitest';
import { markdownToCanvas } from '../src/core/markdown-to-canvas';
import { validateCanvasDocument } from '../src/core/canvas-validation';
import type { CanvasTextNode } from '../src/core/types';

describe('markdownToCanvas', () => {
	it('turns an H1 outline with H2 sections into a linked, valid Canvas', () => {
		const markdown = [
			'# Product',
			'',
			'## Product',
			'',
			'A small idea.',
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
		].join('\n');
		const result = markdownToCanvas(markdown, { filename: 'Product' });

		expect(result.warnings).toEqual([]);
		expect(result.stats).toMatchObject({ sections: 3, nodes: 3, connections: 2 });
		expect(validateCanvasDocument(result.canvas)).toEqual({ valid: true, errors: [] });
		const texts = result.canvas.nodes.filter(
			(node): node is CanvasTextNode => node.type === 'text',
		);
		expect(texts.map((node) => node.text)).toEqual([
			'## Product\n\nA small idea.',
			'Research',
			'## Design\n\nMake it obvious.',
		]);
		expect(result.canvas.edges).toHaveLength(2);
		expect(result.canvas.edges[0]).toMatchObject({ label: 'starts with' });
		expect(result.canvas.edges[1]).not.toHaveProperty('label');
	});

	it('uses the shallowest remaining heading as the section boundary', () => {
		const markdown = '# Title\n\nIntro\n\n### First\n\nA\n\n#### A child\n\nB\n\n### Second\n\nC\n';
		const result = markdownToCanvas(markdown, { filename: 'Title' });
		const texts = result.canvas.nodes.map((node) => String(node.text));
		expect(texts.some((text) => text === 'Intro')).toBe(true);
		expect(texts.filter((text) => text.startsWith('## '))).toHaveLength(2);
		expect(texts[1]).toContain('#### A child');
	});

	it('keeps a headingless document in a single card and accepts a preamble', () => {
		const noHeadings = markdownToCanvas('Just one paragraph.\n');
		expect(noHeadings.canvas.nodes).toHaveLength(1);
		expect(noHeadings.canvas.nodes[0]).toMatchObject({
			type: 'text',
			text: 'Just one paragraph.',
		});

		const preamble = markdownToCanvas('Opening text.\n\n## First\n\nOne.\n\n## Second\n\nTwo.\n');
		expect(preamble.canvas.nodes).toHaveLength(3);
		expect(preamble.canvas.nodes[0]).toMatchObject({ type: 'text', text: 'Opening text.' });
	});

	it('restores file and link nodes only from explicit canvas-file/canvas-link containers', () => {
		const generated = [
			'## diagram.png',
			'',
			'> [!canvas-file]',
			'> ![[assets/diagram.png]]',
			'',
			'## example.com',
			'',
			'> [!canvas-link]',
			'> <https://example.com/docs>',
			'',
		].join('\n');
		const nodes = markdownToCanvas(generated).canvas.nodes;
		expect(nodes[0]).toMatchObject({ type: 'file', file: 'assets/diagram.png' });
		expect(nodes[1]).toMatchObject({ type: 'link', url: 'https://example.com/docs' });

		// Plain outline-looking embeds/autolinks are literal card text, not
		// silently reclassified nodes. This is the same class of ambiguity as a
		// heading or connection-looking line inside a Canvas text card.
		const ambiguous = [
			'## diagram.png',
			'',
			'![[assets/diagram.png]]',
			'',
			'## example.com',
			'',
			'<https://example.com/docs>',
			'',
		].join('\n');
		const textNodes = markdownToCanvas(ambiguous).canvas.nodes;
		expect(textNodes).toHaveLength(2);
		expect(textNodes[0]).toMatchObject({ type: 'text' });
		expect(textNodes[0]).toHaveProperty(
			'text',
			'## diagram.png\n\n![[assets/diagram.png]]',
		);
		expect(textNodes[1]).toMatchObject({
			type: 'text',
			text: '## example.com\n\n<https://example.com/docs>',
		});

		const customHeading = [
			'## Architecture sketch',
			'',
			'> [!canvas-file]',
			'> ![[assets/diagram.png]]',
			'',
		].join('\n');
		expect(markdownToCanvas(customHeading).canvas.nodes[0]).toMatchObject({
			type: 'file',
			file: 'assets/diagram.png',
		});
	});

	it('creates groups from the canvas-group callout and contains only its members', () => {
		const md = [
			'# Board',
			'',
			'> [!canvas-group] Research',
			'> [Alpha](#alpha) · [Beta](#beta)',
			'',
			'## Alpha',
			'',
			'## Beta',
			'',
			'## Gamma',
			'',
		].join('\n');
		const result = markdownToCanvas(md, { filename: 'Board' });
		const groups = result.canvas.nodes.filter((node) => node.type === 'group');
		expect(groups).toHaveLength(1);
		expect(groups[0]?.label).toBe('Research');
		const group = groups[0]!;
		for (const node of result.canvas.nodes) {
			if (node.type !== 'text') continue;
			const centreInside =
				node.x + node.width / 2 >= group.x &&
				node.x + node.width / 2 <= group.x + group.width &&
				node.y + node.height / 2 >= group.y &&
				node.y + node.height / 2 <= group.y + group.height;
			expect(centreInside).toBe(['Alpha', 'Beta'].includes(String(node.text)));
		}
	});

	it('falls back to text with a warning for a malformed file or link container', () => {
		const result = markdownToCanvas(
			'## Broken file\n\n> [!canvas-file]\n> not a wikilink\n\n## Broken link\n\n> [!canvas-link]\n> not an autolink\n',
		);
		expect(result.canvas.nodes.map((node) => node.type)).toEqual(['text', 'text']);
		expect(result.canvas.edges).toEqual([]);
		expect(result.warnings.map((warning) => warning.code)).toEqual([
			'invalid-card-container',
			'invalid-card-container',
		]);
	});

	it('supports wikilink connections but keeps unresolved link lines as content', () => {
		const md = [
			'## Alpha',
			'',
			'- → [[#Beta]]',
			'- → [[#Missing]]',
			'',
			'## Beta',
			'',
		].join('\n');
		const result = markdownToCanvas(md);
		expect(result.canvas.edges).toHaveLength(1);
		expect(result.warnings.map((warning) => warning.code)).toContain('unresolved-link');
		expect(String(result.canvas.nodes.find((node) => String(node.text).startsWith('## Alpha'))?.text)).toContain(
			'- → [[#Missing]]',
		);
	});

	it('does not interpret headings inside fenced code blocks as sections', () => {
		const md = [
			'# Notes',
			'',
			'## Code sample',
			'',
			'```md',
			'## This is code, not a new card',
			'```',
			'',
			'## After',
			'',
		].join('\n');
		const result = markdownToCanvas(md);
		expect(result.stats.sections).toBe(2);
		expect(String(result.canvas.nodes[0]?.text)).toContain('## This is code, not a new card');
	});

	it('keeps unresolved anchors, warns about a title mismatch, and ignores frontmatter as card content', () => {
		const md = [
			'---',
			'title: Test',
			'tags: [one, two]',
			'---',
			'# A different visible title',
			'',
			'## Alpha',
			'',
			'- → [Nope](#nope)',
			'',
		].join('\n');
		const result = markdownToCanvas(md, { filename: 'file-name' });
		expect(result.warnings.map((warning) => warning.code)).toEqual(
			expect.arrayContaining(['frontmatter-not-in-canvas', 'title-mismatch', 'unresolved-link']),
		);
		expect(result.canvas.nodes).toHaveLength(1);
		expect(String(result.canvas.nodes[0]?.text)).toContain('- → [Nope](#nope)');
		expect(String(result.canvas.nodes[0]?.text)).not.toContain('tags: [one, two]');
	});

	it('keeps duplicate headings linkable through the slugger suffixes', () => {
		const md = [
			'## Notes',
			'',
			'- → [Notes](#notes-1)',
			'',
			'## Notes',
			'',
		].join('\n');
		const result = markdownToCanvas(md);
		expect(result.canvas.edges).toHaveLength(1);
		expect(result.canvas.edges[0]?.toNode).toBe(result.canvas.nodes[1]?.id);
	});
});
