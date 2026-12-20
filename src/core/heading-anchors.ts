import GithubSlugger from 'github-slugger';
import { headingText, isHeading, parseMarkdown } from './markdown-utils';

/**
 * Map GFM-style top-level heading slugs back to the heading text Obsidian uses
 * for native same-note heading links. Generated Markdown stays portable, while
 * the plugin can make those links work in Obsidian's reading and live preview
 * views without changing the document.
 */
export function headingAnchorMap(markdown: string): Map<string, string> {
	const slugger = new GithubSlugger();
	const map = new Map<string, string>();
	for (const child of parseMarkdown(markdown).children) {
		if (!isHeading(child)) continue;
		const text = headingText(child);
		const slug = slugger.slug(text);
		if (!map.has(slug)) map.set(slug, text);
	}
	return map;
}
