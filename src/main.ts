import { Notice, Plugin, TFile } from 'obsidian';
import { ConversionService, directionForFile } from './conversion-service';
import type { ConversionDirection } from './conversion-service';
import { strings, warningText } from './i18n';
import { ConversionPreviewModal } from './preview-modal';
import { headingAnchorMap } from './core';
import type { CanvasMarkdownSettings } from './settings';
import { coerceSettings, DEFAULT_SETTINGS } from './settings';
import { CanvasMarkdownSettingTab } from './settings-tab';

export default class CanvasMarkdownRoundtripPlugin extends Plugin {
	settings: CanvasMarkdownSettings = { ...DEFAULT_SETTINGS };
	private service!: ConversionService;

	async onload(): Promise<void> {
		this.settings = coerceSettings(await this.loadData());
		this.service = new ConversionService(this.app, () => this.settings);
		this.addSettingTab(new CanvasMarkdownSettingTab(this));

		const ui = strings();
		this.addRibbonIcon('arrow-left-right', ui.ribbon, () => {
			void this.convertActiveFile();
		});

		this.addCommand({
			id: 'canvas-to-markdown',
			name: ui.commands.canvasToMarkdown,
			checkCallback: (checking) => {
				const file = this.activeFileFor('canvas-to-markdown');
				if (!file) return false;
				if (!checking) void this.convertFile(file);
				return true;
			},
		});
		this.addCommand({
			id: 'markdown-to-canvas',
			name: ui.commands.markdownToCanvas,
			checkCallback: (checking) => {
				const file = this.activeFileFor('markdown-to-canvas');
				if (!file) return false;
				if (!checking) void this.convertFile(file);
				return true;
			},
		});
		this.addCommand({
			id: 'convert-current-file',
			name: ui.commands.convertCurrent,
			checkCallback: (checking) => {
				const file = this.activeConvertibleFile();
				if (!file) return false;
				if (!checking) void this.convertFile(file);
				return true;
			},
		});

		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, file) => {
				if (!(file instanceof TFile)) return;
				const direction = directionForFile(file);
				if (!direction) return;
				menu.addItem((item) => {
					item
						.setTitle(
							direction === 'canvas-to-markdown'
								? ui.menu.canvas
								: ui.menu.markdown,
						)
						.setIcon('arrow-left-right')
						.onClick(() => {
							void this.convertFile(file);
						});
				});
			}),
		);

		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				if (!(file instanceof TFile) || !directionForFile(file)) return;
				void this.service.stateStore.rename(oldPath, file.path);
			}),
		);

		// Standard GFM slug links are portable but Obsidian resolves same-note
		// heading links by heading text. Rewriting the rendered href in memory
		// keeps the Markdown file portable and makes its links native.
		this.registerMarkdownPostProcessor(async (el, ctx) => {
			const file = this.app.vault.getFileByPath(ctx.sourcePath);
			if (!file || file.extension.toLowerCase() !== 'md') return;
			let anchors: Map<string, string>;
			try {
				anchors = headingAnchorMap(await this.app.vault.cachedRead(file));
			} catch {
				return;
			}
			for (const link of Array.from(el.querySelectorAll<HTMLAnchorElement>('a.internal-link'))) {
				const target = link.getAttribute('data-href') ?? link.getAttribute('href') ?? '';
				if (!target.startsWith('#')) continue;
				const heading = anchors.get(target.slice(1));
				if (heading === undefined) continue;
				link.setAttribute('data-href', `#${heading}`);
				link.setAttribute('href', `#${heading}`);
			}
		});
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private activeConvertibleFile(): TFile | null {
		const file = this.app.workspace.getActiveFile();
		if (!file || !(file instanceof TFile)) return null;
		return directionForFile(file) ? file : null;
	}

	private activeFileFor(direction: ConversionDirection): TFile | null {
		const file = this.activeConvertibleFile();
		if (!file) return null;
		return directionForFile(file) === direction ? file : null;
	}

	private async convertActiveFile(): Promise<void> {
		const file = this.activeConvertibleFile();
		if (!file) {
			new Notice(strings().notice.unsupported);
			return;
		}
		await this.convertFile(file);
	}

	private async convertFile(file: TFile): Promise<void> {
		const ui = strings();
		try {
			const prepared = await this.service.prepare(file);
			const needsPreview =
				this.settings.previewBeforeConverting ||
				(prepared.targetFile !== null && !prepared.identical);
			if (needsPreview) {
				new ConversionPreviewModal(this.app, prepared, this.service).open();
				return;
			}
			const result = await this.service.commit(prepared);
			new Notice(
				prepared.identical
					? ui.notice.already.replace('{path}', prepared.targetPath)
					: ui.notice.converted.replace('{path}', prepared.targetPath),
			);
			for (const warning of [...prepared.warnings, ...result.warnings]) {
				new Notice(warningText(warning), 8000);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(`${ui.modal.failed}${message}`, 8000);
		}
	}
}
