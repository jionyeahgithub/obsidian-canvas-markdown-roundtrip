import type { App } from 'obsidian';
import { Modal, Notice } from 'obsidian';
import type { ConversionService, PreparedConversion } from './conversion-service';
import type { Strings } from './i18n';
import { strings, warningText } from './i18n';

export class ConversionPreviewModal extends Modal {
	private readonly ui: Strings = strings();
	private busy = false;
	private errorEl: HTMLElement | null = null;

	constructor(
		app: App,
		private readonly prepared: PreparedConversion,
		private readonly service: ConversionService,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, modalEl, titleEl } = this;
		const ui = this.ui;
		modalEl.addClass('canvas-markdown-roundtrip-modal');
		contentEl.empty();

		titleEl.setText(
			this.prepared.direction === 'canvas-to-markdown'
				? ui.commands.canvasToMarkdown
				: ui.commands.markdownToCanvas,
		);

		const summary = contentEl.createDiv({ cls: 'cmr-summary' });
		const stats = this.prepared.summary;
		summary.createSpan({
			text: `${stats.sections} ${ui.modal.sections} · ${stats.connections} ${ui.modal.connections} · ${stats.groups} ${ui.modal.groups}`,
		});
		const targetLine = contentEl.createDiv({ cls: 'cmr-target' });
		targetLine.createSpan({ text: `${ui.modal.target}: ` });
		targetLine.createEl('code', { text: this.prepared.targetPath });

		if (this.prepared.restoredSnapshot) {
			contentEl.createDiv({ cls: 'cmr-info', text: ui.modal.restored });
		}
		if (this.prepared.identical) {
			contentEl.createDiv({ cls: 'cmr-info', text: ui.modal.identical });
		} else if (this.prepared.targetFile) {
			contentEl.createDiv({ cls: 'cmr-warning', text: ui.modal.overwrite });
		}
		if (this.prepared.warnings.length > 0) {
			const warningBox = contentEl.createDiv({ cls: 'cmr-warnings' });
			warningBox.createDiv({ cls: 'cmr-warning-title', text: ui.modal.warnings });
			const list = warningBox.createEl('ul');
			for (const warning of this.prepared.warnings) {
				list.createEl('li', { text: warningText(warning) });
			}
		}

		const previewLabel = contentEl.createDiv({ cls: 'cmr-preview-label', text: ui.modal.preview });
		previewLabel.setAttr('aria-hidden', 'true');
		const preview = contentEl.createEl('pre', {
			cls: 'cmr-preview',
			text: this.prepared.outputText,
		});
		preview.setAttr('tabindex', '0');
		preview.setAttr('aria-label', ui.modal.preview);

		this.errorEl = contentEl.createDiv({ cls: 'cmr-error' });
		this.errorEl.hide();

		const footer = contentEl.createDiv({ cls: 'cmr-footer' });
		if (this.prepared.identical) {
			const closeButton = footer.createEl('button', {
				cls: 'mod-cta',
				text: ui.modal.close,
			});
			closeButton.addEventListener('click', () => this.close());
		} else {
			const cancelButton = footer.createEl('button', { text: ui.modal.cancel });
			cancelButton.addEventListener('click', () => this.close());
			const confirmButton = footer.createEl('button', {
				cls: this.prepared.targetFile ? 'mod-warning' : 'mod-cta',
				text: this.prepared.targetFile ? ui.modal.replace : ui.modal.convert,
			});
			confirmButton.addEventListener('click', () => {
				void this.commit(confirmButton);
			});
		}
	}

	private async commit(button: HTMLButtonElement): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		const ui = this.ui;
		const originalText = button.textContent ?? ui.modal.convert;
		button.disabled = true;
		button.setText(ui.modal.working);
		if (this.errorEl) this.errorEl.hide();

		try {
			const result = await this.service.commit(this.prepared);
			for (const warning of result.warnings) {
				new Notice(warningText(warning), 8000);
			}
			new Notice(
				this.prepared.identical
					? ui.notice.already.replace('{path}', this.prepared.targetPath)
					: ui.notice.converted.replace('{path}', this.prepared.targetPath),
			);
			this.close();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.busy = false;
			button.disabled = false;
			button.setText(originalText);
			if (this.errorEl) {
				this.errorEl.setText(`${ui.modal.failed}${message}`);
				this.errorEl.show();
			}
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
