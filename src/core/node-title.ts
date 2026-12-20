import type { RootContent } from 'mdast';
import { toString as mdastToString } from 'mdast-util-to-string';
import {
	headingText,
	normalizeNewlines,
	parseMarkdown,
	shiftTopLevelHeadingLevels,
	trimBlankLines,
} from './markdown-utils';

export interface TextNodePresentation {
	title: string;
	body: string;
	mode: 'heading' | 'label' | 'lead' | 'block' | 'empty';
}

const MAX_TITLE_LENGTH = 96;
const MAX_SHORT_HEADING = 32;
const MAX_SUMMARY_HEADING = 46;

function plainInline(text: string): string {
	const tree = parseMarkdown(text);
	return mdastToString(tree).replace(/\s+/g, ' ').trim();
}

function shorten(text: string, maxLength: number): string {
	const normalized = text.replace(/\s+/g, ' ').trim();
	if (normalized.length <= maxLength) return normalized;
	return normalized.slice(0, maxLength).trimEnd();
}

/**
 * For a long paragraph, use a short natural clause as its heading and keep the
 * entire paragraph in the body. No mid-sentence truncation ends up as a
 * heading, and no wording is lost.
 */
function summarizeLead(line: string): string {
	const normalized = line.replace(/\s+/g, ' ').trim();
	const delimiter = /[：:，,。！？!?；;]/;
	for (let index = 2; index < Math.min(normalized.length, MAX_SUMMARY_HEADING + 8); index++) {
		if (delimiter.test(normalized[index] ?? '')) {
			const candidate = normalized.slice(0, index).trim();
			if (candidate.length >= 2) return candidate;
		}
	}
	if (normalized.length <= MAX_SUMMARY_HEADING) return normalized;
	let candidate = normalized.slice(0, MAX_SUMMARY_HEADING);
	const whitespace = candidate.lastIndexOf(' ');
	if (whitespace >= 14) candidate = candidate.slice(0, whitespace);
	candidate = candidate.replace(/[\s,，:：;；.!?。！？]+$/g, '').trim();
	return `${candidate || normalized.slice(0, MAX_SUMMARY_HEADING)}…`;
}

function blockTitle(node: RootContent | null): string {
	if (!node) return 'Note';
	switch (node.type) {
		case 'list': {
			const first = node.children[0];
			const value = first ? shorten(mdastToString(first), MAX_TITLE_LENGTH) : '';
			return value || 'List';
		}
		case 'code':
			return node.lang ? `Code (${node.lang})` : 'Code';
		case 'blockquote': {
			const value = shorten(
				node.children.map((child) => mdastToString(child)).join(' '),
				MAX_TITLE_LENGTH,
			);
			return value || 'Quote';
		}
		case 'table':
			return 'Table';
		case 'thematicBreak':
			return 'Section';
		case 'html':
			return 'Note';
		default:
			return 'Note';
	}
}

/**
 * Turn the text stored in a Canvas text node into a clean section heading and
 * a body. The first heading (or a natural lead line) is promoted instead of
 * duplicating it in both the heading and the body.
 */
export function deriveTextNodePresentation(rawText: string): TextNodePresentation {
	const text = trimBlankLines(normalizeNewlines(rawText));
	if (!text) return { title: 'Untitled', body: '', mode: 'empty' };

	const tree = parseMarkdown(text);
	const first = tree.children[0];

	if (first?.type === 'heading') {
		const start = first.position?.end.offset ?? 0;
		const rest = trimBlankLines(text.slice(start));
		return {
			title: headingText(first) || 'Untitled',
			body: shiftTopLevelHeadingLevels(rest, 3),
			mode: 'heading',
		};
	}

	const length = Array.from(text).length;
	if (!text.includes('\n') && length <= MAX_SHORT_HEADING) {
		const title = plainInline(text) || 'Untitled';
		return { title, body: '', mode: 'label' };
	}

	if (first?.type === 'paragraph') {
		const firstLine = text.split('\n', 1)[0] ?? '';
		if (!text.includes('\n') || Array.from(firstLine).length > MAX_SHORT_HEADING) {
			return {
				title: plainInline(summarizeLead(firstLine)) || 'Untitled',
				body: shiftTopLevelHeadingLevels(text, 3),
				mode: 'lead',
			};
		}
		const rest = trimBlankLines(text.slice(firstLine.length));
		const title = plainInline(firstLine) || 'Untitled';
		return {
			title,
			body: shiftTopLevelHeadingLevels(rest, 3),
			mode: 'lead',
		};
	}

	return {
		title: blockTitle(first ?? null),
		body: shiftTopLevelHeadingLevels(text, 3),
		mode: 'block',
	};
}

/** A readable, deterministic section title for a file node. */
export function deriveFileNodeTitle(file: string): string {
	const normalized = file.replace(/\\/g, '/').replace(/\/+$/g, '');
	const basename = normalized.slice(normalized.lastIndexOf('/') + 1);
	return basename || normalized || 'Attachment';
}

/** A readable, deterministic section title for a URL node. */
export function deriveLinkNodeTitle(url: string): string {
	try {
		const parsed = new URL(url);
		const host = parsed.hostname.replace(/^www\./i, '');
		if (host) return host;
	} catch {
		// Fall through to a readable shortened URL.
	}
	const cleaned = url.replace(/^[a-z][a-z\d+.-]*:\/\//i, '');
	return shorten(cleaned || url || 'Link', MAX_TITLE_LENGTH);
}

/** Make section titles unambiguous for fragment links without ugly IDs. */
export function makeTitleUnique(
	baseTitle: string,
	used: Map<string, number>,
): string {
	const normalized = baseTitle.toLocaleLowerCase();
	let candidate = baseTitle;
	let suffix = 2;
	while (used.has(candidate.toLocaleLowerCase())) {
		candidate = `${baseTitle} (${suffix})`;
		suffix++;
	}
	used.set(normalized, 1);
	used.set(candidate.toLocaleLowerCase(), 1);
	return candidate;
}
