import { normalizeNewlines, parseMarkdown } from './markdown-utils';

export type CanvasContainerKind = 'text' | 'file' | 'link';

const CALLOUT_BY_KIND: Record<CanvasContainerKind, string> = {
	text: 'canvas-card',
	file: 'canvas-file',
	link: 'canvas-link',
};

const CALL_OUT_LINE = /^ {0,3}> ?\[!(canvas-card|canvas-file|canvas-link)\][+-]?[ \t]*$/i;

const KIND_BY_CALLOUT: Record<string, CanvasContainerKind> = {
	'canvas-card': 'text',
	'canvas-file': 'file',
	'canvas-link': 'link',
};

/**
 * Visible, ordinary Markdown blockquote used to delimit literal Canvas card
 * content. It is an Obsidian callout so rich Markdown (including headings,
 * lists, quotes and fences) renders normally without becoming document
 * structure. No mutation of the content is needed.
 */
export function serializeCanvasCard(kind: CanvasContainerKind, content: string): string {
	const normalized = normalizeNewlines(content);
	const marker = `> [!${CALLOUT_BY_KIND[kind]}]`;
	if (normalized === '') return marker;
	const lines = normalized.split('\n').map((line) => (line === '' ? '>' : `> ${line}`));
	return [marker, ...lines].join('\n');
}

/**
 * Decode only the exact callout shape emitted by serializeCanvasCard. The
 * block must be the only top-level block of the section body, so a hand-written
 * blockquote in ordinary Markdown is never consumed silently.
 */
export function parseCanvasCardCallout(
	rawBody: string,
): { kind: CanvasContainerKind; content: string } | null {
	const normalized = normalizeNewlines(rawBody);
	const tree = parseMarkdown(normalized);
	if (tree.children.length !== 1) return null;
	const blockquote = tree.children[0];
	if (!blockquote || blockquote.type !== 'blockquote') return null;
	const start = blockquote.position?.start.offset;
	const end = blockquote.position?.end.offset;
	if (start === undefined || end === undefined) return null;
	const raw = normalized.slice(start, end);
	const lines = raw.split('\n');
	const first = lines.shift() ?? '';
	const match = CALL_OUT_LINE.exec(first);
	if (!match) return null;
	const callout = (match[1] ?? '').toLocaleLowerCase();
	const kind = KIND_BY_CALLOUT[callout];
	if (!kind) return null;
	const contentLines: string[] = [];
	for (const line of lines) {
		const prefix = /^ {0,3}> ?(.*)$/.exec(line);
		if (!prefix) return null;
		contentLines.push(prefix[1] ?? '');
	}
	const content = contentLines.join('\n');
	return { kind, content };
}
