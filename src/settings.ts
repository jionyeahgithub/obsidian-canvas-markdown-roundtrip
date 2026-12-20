import {
	DEFAULT_CARD_WIDTH,
	DEFAULT_HORIZONTAL_GAP,
	DEFAULT_MAX_GRID_COLUMNS,
	DEFAULT_VERTICAL_GAP,
} from './core/types';

export interface CanvasMarkdownSettings {
	showDocumentTitle: boolean;
	includeConnections: boolean;
	previewBeforeConverting: boolean;
	openAfterConverting: boolean;
	preserveRoundTripData: boolean;
	cardWidth: number;
	horizontalGap: number;
	verticalGap: number;
	maxGridColumns: number;
}

export const DEFAULT_SETTINGS: CanvasMarkdownSettings = {
	showDocumentTitle: true,
	includeConnections: true,
	previewBeforeConverting: true,
	openAfterConverting: true,
	preserveRoundTripData: true,
	cardWidth: DEFAULT_CARD_WIDTH,
	horizontalGap: DEFAULT_HORIZONTAL_GAP,
	verticalGap: DEFAULT_VERTICAL_GAP,
	maxGridColumns: DEFAULT_MAX_GRID_COLUMNS,
};

/**
 * Bump this whenever the clean conversion profile changes in a way that makes
 * an old cached Markdown/Canvas pair unsuitable for byte-exact restoration.
 * Version 2 introduced explicit canvas-card/file/link callout containers.
 */
export const CONVERSION_FORMAT_VERSION = 2;

export function settingsSignature(settings: CanvasMarkdownSettings): string {
	return JSON.stringify({
		format: CONVERSION_FORMAT_VERSION,
		showDocumentTitle: settings.showDocumentTitle,
		includeConnections: settings.includeConnections,
		cardWidth: settings.cardWidth,
		horizontalGap: settings.horizontalGap,
		verticalGap: settings.verticalGap,
		maxGridColumns: settings.maxGridColumns,
	});
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, Math.round(value)));
}

export function coerceSettings(data: unknown): CanvasMarkdownSettings {
	const settings: CanvasMarkdownSettings = { ...DEFAULT_SETTINGS };
	if (!data || typeof data !== 'object' || Array.isArray(data)) return settings;
	const record = data as Record<string, unknown>;
	const booleanKeys = [
		'showDocumentTitle',
		'includeConnections',
		'previewBeforeConverting',
		'openAfterConverting',
		'preserveRoundTripData',
	] as const;
	for (const key of booleanKeys) {
		if (typeof record[key] === 'boolean') settings[key] = record[key];
	}
	const numericKeys = {
		cardWidth: [280, 800],
		horizontalGap: [40, 240],
		verticalGap: [16, 160],
		maxGridColumns: [1, 6],
	} as const;
	for (const [key, [min, max]] of Object.entries(numericKeys) as Array<
		['cardWidth' | 'horizontalGap' | 'verticalGap' | 'maxGridColumns', [number, number]]
	>) {
		const value = record[key];
		if (typeof value === 'number' && Number.isFinite(value)) {
			settings[key] = clamp(value, min, max);
		}
	}
	return settings;
}
