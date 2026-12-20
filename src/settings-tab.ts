import type { SettingDefinitionItem } from 'obsidian';
import { PluginSettingTab } from 'obsidian';
import type CanvasMarkdownRoundtripPlugin from './main';
import type { CanvasMarkdownSettings } from './settings';
import { DEFAULT_SETTINGS } from './settings';
import { strings } from './i18n';

export class CanvasMarkdownSettingTab extends PluginSettingTab {
	constructor(private readonly plugin: CanvasMarkdownRoundtripPlugin) {
		super(plugin.app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const ui = strings().settings;
		return [
			{
				name: ui.showDocumentTitle,
				desc: ui.showDocumentTitleDesc,
				control: { type: 'toggle', key: 'showDocumentTitle' },
			},
			{
				name: ui.includeConnections,
				desc: ui.includeConnectionsDesc,
				control: { type: 'toggle', key: 'includeConnections' },
			},
			{
				name: ui.previewBeforeConverting,
				desc: ui.previewBeforeConvertingDesc,
				control: { type: 'toggle', key: 'previewBeforeConverting' },
			},
			{
				name: ui.openAfterConverting,
				desc: ui.openAfterConvertingDesc,
				control: { type: 'toggle', key: 'openAfterConverting' },
			},
			{
				type: 'group',
				heading: ui.layoutHeading,
				items: [
					{
						name: ui.cardWidth,
						desc: ui.cardWidthDesc,
						control: {
							type: 'slider',
							key: 'cardWidth',
							min: 280,
							max: 800,
							step: 20,
							displayFormat: (value) => `${value} px`,
						},
					},
					{
						name: ui.horizontalGap,
						desc: ui.horizontalGapDesc,
						control: {
							type: 'slider',
							key: 'horizontalGap',
							min: 40,
							max: 240,
							step: 8,
							displayFormat: (value) => `${value} px`,
						},
					},
					{
						name: ui.verticalGap,
						desc: ui.verticalGapDesc,
						control: {
							type: 'slider',
							key: 'verticalGap',
							min: 16,
							max: 160,
							step: 8,
							displayFormat: (value) => `${value} px`,
						},
					},
					{
						name: ui.maxGridColumns,
						desc: ui.maxGridColumnsDesc,
						control: {
							type: 'slider',
							key: 'maxGridColumns',
							min: 1,
							max: 6,
							step: 1,
						},
					},
				],
			},
			{
				type: 'group',
				heading: ui.roundTripHeading,
				items: [
					{
						name: ui.preserveRoundTripData,
						desc: ui.preserveRoundTripDataDesc,
						control: { type: 'toggle', key: 'preserveRoundTripData' },
					},
					{
						name: ui.resetDefaults,
						desc: ui.resetDefaultsDesc,
						action: () => {
							Object.assign(this.plugin.settings, DEFAULT_SETTINGS);
							void this.plugin.saveSettings().then(() => this.update());
						},
					},
				],
			},
		];
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as keyof CanvasMarkdownSettings];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		(this.plugin.settings as unknown as Record<string, unknown>)[key] = value;
		await this.plugin.saveSettings();
	}
}
