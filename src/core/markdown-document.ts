import GithubSlugger from 'github-slugger';
import type { Blockquote, Heading, RootContent } from 'mdast';
import {
	escapeInlineLiteral,
	headingText,
	isHeading,
	normalizeNewlines,
	parseMarkdown,
	shiftTopLevelHeadingLevels,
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
	/** Canonical text stored in the Canvas node. */
	text: string;
	/** Canonical body without the structural heading or connection list. */
	body: string;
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
			const start = heading.position?.end.offset ?? 0;
			const next = sectionHeadings[index + 1]?.position?.start.offset ?? source.length;
			const title = headingText(heading) || 'Untitled';
			const bodyWithConnections = trimBlankLines(source.slice(start, next));
			const { body: rawBody, lines } = splitTrailingConnectionBlock(bodyWithConnections);
			const body = shiftTopLevelHeadingLevels(rawBody, 3);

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
					? [body, unresolvedLines.join('\n')].filter(Boolean).join('\n\n')
					: body;
			const escapedTitle = escapeInlineLiteral(title);
			const text = bodyForNode
				? `## ${escapedTitle}\n\n${bodyForNode}`
				: `## ${escapedTitle}`;
			sections.push({ title, text, body: bodyForNode, connections });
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
