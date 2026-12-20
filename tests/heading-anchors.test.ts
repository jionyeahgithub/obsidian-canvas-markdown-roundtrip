import { describe, expect, it } from 'vitest';
import { headingAnchorMap } from '../src/core/heading-anchors';
import { canvasToMarkdown } from '../src/core/canvas-to-markdown';
import { markdownToCanvas } from '../src/core/markdown-to-canvas';

describe('headingAnchorMap', () => {
	it('maps GFM slugs, including duplicate suffixes, back to real heading text', () => {
		const map = headingAnchorMap('# Title\n\n## Why it works\n\n## 中文主题\n\n### Why it works\n');
		expect(map.get('title')).toBe('Title');
		expect(map.get('why-it-works')).toBe('Why it works');
		expect(map.get('why-it-works-1')).toBe('Why it works');
		expect(map.get('中文主题')).toBe('中文主题');
	});

	it('keeps section titles unique against headings inside card bodies', () => {
		const markdown = canvasToMarkdown({
			nodes: [
				{ id: 'a', type: 'text', text: 'Alpha\n\n### Design\n\nA note', x: 0, y: 0, width: 300, height: 100 },
				{ id: 'b', type: 'text', text: 'Design', x: 500, y: 0, width: 300, height: 100 },
			],
			edges: [{ id: 'e', fromNode: 'a', toNode: 'b' }],
		}).markdown;
		expect(markdown).toContain('## Design (2)\n');
		expect(markdown).toContain('[Design (2)](#design-2)');
		expect(markdownToCanvas(markdown).canvas.edges).toHaveLength(1);
		const again = canvasToMarkdown(markdownToCanvas(markdown).canvas).markdown;
		expect(again).toBe(markdown);
	});
});
