/**
 * JSON Canvas 1.0 types plus deliberately-open extension fields. Unknown
 * properties are kept on parsed objects so the plugin never has to pretend
 * that an Obsidian or third-party extension does not exist.
 */

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left';
export type CanvasEnd = 'none' | 'arrow';

export interface CanvasNodeBase {
	id: string;
	type: string;
	x: number;
	y: number;
	width: number;
	height: number;
	color?: string;
	[key: string]: unknown;
}

export interface CanvasTextNode extends CanvasNodeBase {
	type: 'text';
	text: string;
}

export interface CanvasFileNode extends CanvasNodeBase {
	type: 'file';
	file: string;
	subpath?: string;
}

export interface CanvasLinkNode extends CanvasNodeBase {
	type: 'link';
	url: string;
}

export interface CanvasGroupNode extends CanvasNodeBase {
	type: 'group';
	label?: string;
	background?: string;
	backgroundStyle?: string;
}

export type CanvasNode =
	| CanvasTextNode
	| CanvasFileNode
	| CanvasLinkNode
	| CanvasGroupNode
	| CanvasNodeBase;

export interface CanvasEdge {
	id: string;
	fromNode: string;
	fromSide?: CanvasSide;
	fromEnd?: CanvasEnd;
	toNode: string;
	toSide?: CanvasSide;
	toEnd?: CanvasEnd;
	color?: string;
	label?: string;
	[key: string]: unknown;
}

export interface CanvasDocument {
	nodes: CanvasNode[];
	edges: CanvasEdge[];
	[key: string]: unknown;
}

/** Top-level, non-visual metadata written on Canvases created from Markdown. */
export const CANVAS_METADATA_KEY = 'canvasMarkdownRoundtrip';

export interface CanvasRoundtripMetadata {
	version: 1;
	/** Section order of the Markdown source, independent of layout direction. */
	order: string[];
}

export type ConversionWarningCode =
	| 'invalid-canvas'
	| 'unknown-node-type'
	| 'edge-endpoint-missing'
	| 'edge-incident-to-group'
	| 'duplicate-node-id'
	| 'duplicate-edge-id'
	| 'empty-text-node'
	| 'empty-markdown'
	| 'no-sections'
	| 'unresolved-link'
	| 'ambiguous-link'
	| 'title-mismatch'
	| 'frontmatter-not-in-canvas'
	| 'non-integer-geometry'
	| 'duplicate-id-regenerated'
	| 'unknown-heading-level'
	| 'unsupported-node'
	| 'invalid-card-container'
	| 'state-save-failed';

export interface ConversionWarning {
	code: ConversionWarningCode;
	message: string;
}

export interface CanvasToMarkdownStats {
	nodes: number;
	sections: number;
	textNodes: number;
	fileNodes: number;
	linkNodes: number;
	groups: number;
	connections: number;
	skippedConnections: number;
}

export interface CanvasToMarkdownOptions {
	/** Usually the canvas file basename. */
	documentTitle?: string;
	includeDocumentTitle?: boolean;
	includeConnections?: boolean;
}

export interface CanvasToMarkdownResult {
	markdown: string;
	stats: CanvasToMarkdownStats;
	warnings: ConversionWarning[];
}

export interface MarkdownToCanvasOptions {
	/** Base name of the Markdown note, used only for a title-mismatch warning. */
	filename?: string;
	documentTitle?: string;
	cardWidth?: number;
	horizontalGap?: number;
	verticalGap?: number;
	maxGridColumns?: number;
}

export interface MarkdownToCanvasStats {
	sections: number;
	nodes: number;
	textNodes: number;
	fileNodes: number;
	linkNodes: number;
	groups: number;
	connections: number;
	unresolvedLinks: number;
}

export interface MarkdownToCanvasResult {
	canvas: CanvasDocument;
	canvasText: string;
	stats: MarkdownToCanvasStats;
	warnings: ConversionWarning[];
}

export const DEFAULT_CARD_WIDTH = 420;
export const DEFAULT_HORIZONTAL_GAP = 96;
export const DEFAULT_VERTICAL_GAP = 48;
export const DEFAULT_MAX_GRID_COLUMNS = 3;
