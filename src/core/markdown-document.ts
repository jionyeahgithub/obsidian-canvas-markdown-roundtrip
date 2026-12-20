import GithubSlugger from 'github-slugger';
import type { Blockquote, Heading, RootContent } from 'mdast';
import { parseCanvasCardCallout } from './card-format';
import type { CanvasContainerKind } from './card-format';
import {
	escapeInlineLiteral,
	headingText,
	isHeading,
	normalizeNewlines,
	parseMarkdown,
	trimBlankLines,
} from './markdown-utils';
import type { ConversionWarning } from './types';

export interface ParsedConnection {
	targetIndex: number;
	label?: string;
	rawLine: string;
}

export interface ParsedSection {
	title: string;
	/** The node type restored by this section. */
	kind: CanvasContainerKind;
	/** Exact text for a text card, or the canonical payload for a file/link. */
	text: string;
	/** Section body without the structural heading or connection list. */
	body: string;
	file?: string;
	subpath?: string;
	url?: string;
	connections: ParsedConnection[];
}

export interface ParsedGroup {
	label: string;
	members: number[];
}

export interface ParsedMarkdownDocument {
	documentTitle: string | null;
	preamble: string;
	sections: ParsedSection[];
	groups: ParsedGroup[];
	frontmatter: string | null;
	nodeLevel: number | null;
	warnings: ConversionWarning[];
}

const CONNECTION_ARROW = '(?:→|->)';
const MD_CONNECTION = new RegExp(
	`^[-*] ${CONNECTION_ARROW} \\[((?:\\\\.|[^\\]\\\\])+)\\]\\(#([^)\\s]+)\\)(?: — (.*))?$`,
);
const WIKI_CONNECTION = new RegExp(
	`^[-*] ${CONNECTION_ARROW} \\[\\[#([^\\]|]+)(?:\\|[^\\]]+)?\\]\\](?: — (.*))?$`,
);
const CALLOUT_FIRST_LINE = /^\s{0,3}>\s*\[!canvas-group\][+-]?(?:\s+(.*))?\s*$/i;

function safeDecode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function splitTrailingConnectionBlock(body: string): { body: string; lines: string[] } {
	const lines = normalizeNewlines(body).split('\n');
	let end = lines.length;
	while (end > 0 && (lines[end - 1] ?? '').trim() === '') end--;
	let start = end;
	const connectionLines: string[] = [];
	while (start > 0) {
		const line = lines[start - 1] ?? '';
		if (!MD_CONNECTION.test(line) && !WIKI_CONNECTION.test(line)) break;
		connectionLines.unshift(line);
		start--;
	}
	if (connectionLines.length === 0) {
		return { body: trimBlankLines(lines.join('\n')), lines: [] };
	}

	// The connection list is a single contiguous list. Keep an accidental
	// second list authored above it as ordinary body content.
	while (start > 0 && (lines[start - 1] ?? '').trim() === '') start--;
	return {
		body: trimBlankLines(lines.slice(0, start).join('\n')),
		lines: connectionLines,
	};
}

function parseConnectionLine(line: string): {
	kind: 'slug' | 'title';
	target: string;
	label?: string;
} | null {
	const mdMatch = line.match(MD_CONNECTION);
	if (mdMatch) {
		const label = mdMatch[3]?.trim();
		return {
			kind: 'slug',
			target: mdMatch[2] ?? '',
			...(label ? { label } : {}),
		};
	}
	const wikiMatch = line.match(WIKI_CONNECTION);
	if (wikiMatch) {
		const label = wikiMatch[2]?.trim();
		return {
			kind: 'title',
			target: wikiMatch[1] ?? '',
			...(label ? { label } : {}),
		};
	}
	return null;
}

function parseGroupCallout(raw: string): { label: string; body: string } | null {
	const lines = normalizeNewlines(raw).split('\n');
	const match = (lines[0] ?? '').match(CALLOUT_FIRST_LINE);
	if (!match) return null;
	const label = (match[1] ?? '').replace(/\s+/g, ' ').trim();
	const body = lines
		.slice(1)
		.map((line) => line.replace(/^\s{0,3}>\s?/, ''))
		.join('\n');
	return { label, body };
}

function extractMemberLinks(body: string): Array<{ kind: 'slug' | 'title'; target: string }> {
	const links: Array<{ kind: 'slug' | 'title'; target: string }> = [];
	const mdLink = /\[((?:\\.|[^\]])+)\]\(#([^)\s]+)\)/g;
	for (const match of body.matchAll(mdLink)) {
		links.push({ kind: 'slug', target: match[2] ?? '' });
	}
	const wikiLink = /\[\[#([^\]|]+)(?:\|[^\]]+)?\]\]/g;
	for (const match of body.matchAll(wikiLink)) {
		links.push({ kind: 'title', target: match[1] ?? '' });
	}
	return links;
}

function rawOf(markdown: string, node: RootContent): string {
	const start = node.position?.start.offset;
	const end = node.position?.end.offset;
	if (start === undefined || end === undefined) return '';
	return markdown.slice(start, end);
}

function headingSourceContent(rawHeading: string): string {
	const lines = normalizeNewlines(rawHeading).split('\n');
	const first = lines[0] ?? '';
	const atx = /^ {0,3}#{1,6}(?:[ \t]+|$)(.*)$/.exec(first);
	if (atx) return (atx[1] ?? '').replace(/[ \t]+#+[ \t]*$/, '');
	// Setext heading: the last line is the underline.
	return lines.length > 1 ? trimBlankLines(lines.slice(0, -1).join('\n')) : '';
}

function parseEmbedPayload(content: string): { file: string; subpath?: string } | null {
	const match = /^!\[\[([^[\]|#\n]+)(?:#([^[\]|#\n]+))?\]\]$/.exec(content.trim());
	if (!match) return null;
	return {
		file: (match[1] ?? '').trim(),
		...(match[2] ? { subpath: `#${match[2].trim()}` } : {}),
	};
}

function parseAutolinkPayload(content: string): string | null {
	const match = /^<([a-z][a-z\d+.-]*:[^\s<>]+)>$/i.exec(content.trim());
	return match ? (match[1] ?? '') : null;
}

function isGroupCallout(node: RootContent, markdown: string): node is Blockquote {
	if (node.type !== 'blockquote') return false;
	const firstLine = normalizeNewlines(rawOf(markdown, node)).split('\n')[0] ?? '';
	return CALLOUT_FIRST_LINE.test(firstLine);
}

/**
 * Parse the clean Markdown profile produced by canvasToMarkdown, while also
 * accepting ordinary Markdown outlines. A section is the content below each
 * heading at the document's shallowest non-title heading level.
 */
export function parseBridgeMarkdown(markdown: string): ParsedMarkdownDocument {
	const source = normalizeNewlines(markdown);
	const warnings: ConversionWarning[] = [];
	const tree = parseMarkdown(source);
	const nonYaml = tree.children.filter((child) => child.type !== 'yaml');
	const yamlNode = tree.children.find((child) => child.type === 'yaml');
	const frontmatter = yamlNode ? rawOf(source, yamlNode) : null;
	if (frontmatter) {
		warnings.push({
			code: 'frontmatter-not-in-canvas',
			message:
				'YAML frontmatter is not put inside Canvas cards. Lossless round-trip data keeps it for the return conversion.',
		});
	}

	let documentTitle: string | null = null;
	let titleNode: RootContent | null = null;
	const first = nonYaml[0];
	if (first?.type === 'heading' && first.depth === 1) {
		documentTitle = headingText(first) || null;
		titleNode = first;
	}
	const rest = nonYaml.filter((child) => child !== titleNode);
	const headingLevels = rest.filter(isHeading).map((heading) => heading.depth);
	const nodeLevel = headingLevels.length > 0 ? Math.min(...headingLevels) : null;

	const sectionHeadings: Heading[] = [];
	if (nodeLevel !== null) {
		for (const child of rest) {
			if (isHeading(child) && child.depth === nodeLevel) sectionHeadings.push(child);
		}
	}
	const firstSectionOffset =
		sectionHeadings[0]?.position?.start.offset ?? Number.POSITIVE_INFINITY;
	const sectionByOffset = new Map<number, number>();
	sectionHeadings.forEach((heading, index) => {
		const offset = heading.position?.start.offset;
		if (offset !== undefined) sectionByOffset.set(offset, index);
	});

	// Build anchor lookup against the source document's actual top-level
	// headings, in the same order Markdown renderers allocate heading ids.
	const slugToSections = new Map<string, number[]>();
	const titleToSections = new Map<string, number[]>();
	const slugger = new GithubSlugger();
	for (const child of tree.children) {
		if (!isHeading(child)) continue;
		const text = headingText(child);
		const slug = slugger.slug(text);
		const offset = child.position?.start.offset;
		if (offset === undefined) continue;
		const index = sectionByOffset.get(offset);
		if (index === undefined) continue;
		slugToSections.set(slug, [...(slugToSections.get(slug) ?? []), index]);
		const titleKey = text.toLocaleLowerCase();
		titleToSections.set(titleKey, [...(titleToSections.get(titleKey) ?? []), index]);
	}

	const resolveTarget = (
		kind: 'slug' | 'title',
		target: string,
	): { index: number | null; ambiguous: boolean } => {
		const decoded = safeDecode(target).trim();
		const titleKey = decoded.toLocaleLowerCase();
		let candidates: number[] | undefined;
		if (kind === 'title') {
			candidates = titleToSections.get(titleKey);
		} else {
			candidates = slugToSections.get(target) ?? slugToSections.get(decoded);
			if (!candidates) candidates = titleToSections.get(titleKey);
		}
		if (!candidates || candidates.length === 0) return { index: null, ambiguous: false };
		return { index: candidates[0] ?? null, ambiguous: candidates.length > 1 };
	};

	// Group callouts live in the front matter area between the title and the
	// first section. They are a presentation of group membership, not a card.
	const groups: ParsedGroup[] = [];
	const groupNodes = new Set<RootContent>();
	for (const child of rest) {
		const start = child.position?.start.offset ?? Number.POSITIVE_INFINITY;
		if (start >= firstSectionOffset) break;
		if (!isGroupCallout(child, source)) continue;
		const parsed = parseGroupCallout(rawOf(source, child));
		if (!parsed) continue;
		groupNodes.add(child);
		const members: number[] = [];
		for (const link of extractMemberLinks(parsed.body)) {
			const resolved = resolveTarget(link.kind, link.target);
			if (resolved.index === null) {
				warnings.push({
					code: 'unresolved-link',
					message: `A group member link “${link.target}” does not point to a section.`,
				});
				continue;
			}
			if (resolved.ambiguous) {
				warnings.push({
					code: 'ambiguous-link',
					message: `A group member link “${link.target}” matches several sections; the first was used.`,
				});
			}
			if (!members.includes(resolved.index)) members.push(resolved.index);
		}
		groups.push({ label: parsed.label, members });
	}

	const preambleParts: string[] = [];
	for (const child of rest) {
		const start = child.position?.start.offset ?? Number.POSITIVE_INFINITY;
		if (start >= firstSectionOffset) break;
		if (groupNodes.has(child)) continue;
		const raw = trimBlankLines(rawOf(source, child));
		if (raw) preambleParts.push(raw);
	}
	const preamble = trimBlankLines(preambleParts.join('\n\n'));

	const sections: ParsedSection[] = [];
	if (nodeLevel !== null) {
		for (let index = 0; index < sectionHeadings.length; index++) {
			const heading = sectionHeadings[index]!;
			const headingStart = heading.position?.start.offset ?? 0;
			const start = heading.position?.end.offset ?? 0;
			const next = sectionHeadings[index + 1]?.position?.start.offset ?? source.length;
			const title = headingText(heading) || 'Untitled';
			const bodyWithConnections = trimBlankLines(source.slice(start, next));
			const { body: rawBody, lines } = splitTrailingConnectionBlock(bodyWithConnections);

			const connections: ParsedConnection[] = [];
			const unresolvedLines: string[] = [];
			for (const line of lines) {
				const parsed = parseConnectionLine(line);
				if (!parsed) {
					unresolvedLines.push(line);
					continue;
				}
				const resolved = resolveTarget(parsed.kind, parsed.target);
				if (resolved.index === null) {
					unresolvedLines.push(line);
					warnings.push({
						code: 'unresolved-link',
						message: `Kept an unresolved connection in the section body: ${line}`,
					});
					continue;
				}
				if (resolved.ambiguous) {
					warnings.push({
						code: 'ambiguous-link',
						message: `A connection target “${parsed.target}” matches several sections; the first was used.`,
					});
				}
				connections.push({
					targetIndex: resolved.index,
					...(parsed.label ? { label: parsed.label } : {}),
					rawLine: line,
				});
			}

			const bodyForNode =
				unresolvedLines.length > 0
					? [rawBody, unresolvedLines.join('\n')].filter(Boolean).join('\n\n')
					: rawBody;

			const callout = parseCanvasCardCallout(bodyForNode);
			let kind: CanvasContainerKind = 'text';
			let text = bodyForNode;
			let file: string | undefined;
			let subpath: string | undefined;
			let url: string | undefined;
			if (callout) {
				if (callout.kind === 'text') {
					text = callout.content;
				} else if (callout.kind === 'file') {
					const embed = parseEmbedPayload(callout.content);
					if (embed) {
						kind = 'file';
						text = callout.content;
						file = embed.file;
						subpath = embed.subpath;
					} else {
						warnings.push({
							code: 'invalid-card-container',
							message: 'A canvas-file callout does not contain a single valid Obsidian embed.',
						});
						text = callout.content;
					}
				} else {
					const parsedUrl = parseAutolinkPayload(callout.content);
					if (parsedUrl) {
						kind = 'link';
						text = callout.content;
						url = parsedUrl;
					} else {
						warnings.push({
							code: 'invalid-card-container',
							message: 'A canvas-link callout does not contain a single valid autolink.',
						});
						text = callout.content;
					}
				}
			} else if (bodyForNode === '') {
				// A heading-only section restores the heading's inline source.
				// Thus Canvas text "Alpha" becomes "## Alpha" and back unchanged.
				text = headingSourceContent(source.slice(headingStart, start));
			} else {
				// Ordinary Markdown outlines are supported: an H2 section title
				// is normalized structurally, while its body stays literal and
				// unshifted. This is also the unambiguous bare Canvas form.
				const headingContent = headingSourceContent(source.slice(headingStart, start));
				const normalizedHeading = headingContent.includes('\n')
					? escapeInlineLiteral(title)
					: headingContent;
				text = `## ${normalizedHeading}\n\n${bodyForNode}`;
			}

			sections.push({
				title,
				kind,
				text,
				body: bodyForNode,
				...(file ? { file } : {}),
				...(subpath ? { subpath } : {}),
				...(url ? { url } : {}),
				connections,
			});
		}
	}

	return {
		documentTitle,
		preamble,
		sections,
		groups,
		frontmatter,
		nodeLevel,
		warnings,
	};
}
