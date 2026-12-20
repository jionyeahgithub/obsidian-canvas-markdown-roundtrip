import type { Heading, Root, RootContent } from 'mdast';
import { toString as mdastToString } from 'mdast-util-to-string';
import remarkFrontmatter from 'remark-frontmatter';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

const markdownProcessor = unified().use(remarkParse).use(remarkFrontmatter);

export function parseMarkdown(markdown: string): Root {
	return markdownProcessor.parse(markdown);
}

export function isHeading(node: RootContent): node is Heading {
	return node.type === 'heading';
}

/** The rendered text of a heading, without Markdown syntax or `#` markers. */
export function headingText(heading: Heading): string {
	return mdastToString(heading).replace(/\s+/g, ' ').trim();
}

export function normalizeNewlines(text: string): string {
	return text.replace(/\r\n?/g, '\n');
}

export function trimBlankLines(text: string): string {
	const lines = text.split('\n');
	let start = 0;
	let end = lines.length;
	while (start < end && (lines[start] ?? '').trim() === '') start++;
	while (end > start && (lines[end - 1] ?? '').trim() === '') end--;
	return lines.slice(start, end).join('\n');
}

/**
 * Make literal text safe inside a heading or a link label. This is only used
 * for generated titles. Hand-written Markdown is never rewritten this way.
 */
export function escapeInlineLiteral(text: string): string {
	return text.replace(/([\\`*_[\]<>~$])/g, '\\$1').replace(/\s+/g, ' ').trim();
}

export function escapeLinkLabel(text: string): string {
	return escapeInlineLiteral(text);
}

function shiftHeading(raw: string, newDepth: number): string {
	const atx = raw.match(/^[ \t]{0,3}#{1,6}(?:[ \t]+|$)([\s\S]*)$/);
	if (atx) {
		const content = (atx[1] ?? '').replace(/[ \t]+#+[ \t]*$/g, '').trim();
		return `${'#'.repeat(newDepth)}${content ? ` ${content}` : ''}`;
	}

	// Setext headings (a paragraph followed by === or ---) are converted to
	// ATX headings so their new depth is unambiguous.
	const lines = raw.replace(/\n[ \t]*(?:=+|-+)[ \t]*\s*$/, '').split('\n');
	const content = lines.map((line) => line.trim()).join(' ').trim();
	return `${'#'.repeat(newDepth)}${content ? ` ${content}` : ''}`;
}

/**
 * Shift all top-level headings that are shallower than `minLevel` so they sit
 * below the structural heading of a card. Relative heading depth is preserved
 * as far as Markdown's six levels allow. Headings in fenced code, blockquotes,
 * lists, and other nested Markdown are left untouched.
 */
export function shiftTopLevelHeadingLevels(markdown: string, minLevel: number): string {
	const tree = parseMarkdown(markdown);
	const headings = tree.children.filter(isHeading);
	if (headings.length === 0) return markdown;

	const shallowest = Math.min(...headings.map((heading) => heading.depth));
	if (shallowest >= minLevel) return markdown;

	const delta = minLevel - shallowest;
	const edits: Array<{ start: number; end: number; value: string }> = [];
	for (const heading of headings) {
		const newDepth = Math.min(6, heading.depth + delta);
		if (newDepth === heading.depth) continue;
		const start = heading.position?.start.offset;
		const end = heading.position?.end.offset;
		if (start === undefined || end === undefined) continue;
		edits.push({
			start,
			end,
			value: shiftHeading(markdown.slice(start, end), newDepth),
		});
	}

	let result = markdown;
	for (const edit of edits.sort((a, b) => b.start - a.start)) {
		result = `${result.slice(0, edit.start)}${edit.value}${result.slice(edit.end)}`;
	}
	return result;
}

/**
 * Get a line from the front of a card body without splitting a Markdown
 * heading into the middle of an inline code span. The title is always plain
 * text; the untouched remainder stays in the document body.
 */
export function takeLeadLine(text: string, maxLength: number): { lead: string; rest: string } {
	const firstNewline = text.indexOf('\n');
	const firstLine = firstNewline === -1 ? text : text.slice(0, firstNewline);
	let cut = firstLine.length;

	if (cut > maxLength) {
		const candidate = firstLine.slice(0, maxLength);
		const sentenceEnd = Math.max(
			candidate.lastIndexOf('。'),
			candidate.lastIndexOf('！'),
			candidate.lastIndexOf('？'),
			candidate.lastIndexOf('.'),
			candidate.lastIndexOf('!'),
			candidate.lastIndexOf('?'),
			candidate.lastIndexOf('；'),
			candidate.lastIndexOf(';'),
		);
		if (sentenceEnd >= Math.floor(maxLength * 0.35)) {
			cut = sentenceEnd + 1;
		} else {
			const whitespace = candidate.search(/\s\S*$/);
			cut = whitespace > Math.floor(maxLength * 0.5) ? whitespace : maxLength;
		}
	}

	cut = Math.max(1, cut);
	const lead = firstLine.slice(0, cut).trim();
	const restOfLine = firstLine.slice(cut).replace(/^\s+/, '');
	const restOfText = firstNewline === -1 ? '' : text.slice(firstNewline + 1);
	const rest = [restOfLine, restOfText].filter((part) => part.length > 0).join('\n').replace(/^\n+/, '');
	return { lead, rest };
}
