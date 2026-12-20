import type { App } from 'obsidian';
import { normalizePath } from 'obsidian';

export const SIDECAR_DIR = '.canvas-markdown-roundtrip';

export interface BridgeState {
	version: 1;
	markdown: string;
	canvas: string;
	signature: string;
	updatedAt: string;
}

function isBridgeState(value: unknown): value is BridgeState {
	if (!value || typeof value !== 'object') return false;
	const state = value as Partial<BridgeState>;
	return (
		state.version === 1 &&
		typeof state.markdown === 'string' &&
		typeof state.canvas === 'string' &&
		typeof state.signature === 'string'
	);
}

export function pairStem(filePath: string): string {
	return filePath.replace(/\.(md|canvas)$/i, '');
}

export function statePathFor(filePath: string): string {
	return normalizePath(`${SIDECAR_DIR}/${pairStem(filePath)}.json`);
}

/**
 * Lossless state lives in a hidden, plugin-owned folder. It contains the last
 * exact Markdown + Canvas pair so an unedited source can be restored byte for
 * byte without putting a single metadata comment in the document.
 */
export class BridgeStateStore {
	constructor(private readonly app: App) {}

	async read(filePath: string): Promise<BridgeState | null> {
		const path = statePathFor(filePath);
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(path))) return null;
		try {
			const parsed: unknown = JSON.parse(await adapter.read(path));
			return isBridgeState(parsed) ? parsed : null;
		} catch {
			return null;
		}
	}

	async write(filePath: string, state: BridgeState): Promise<void> {
		const path = statePathFor(filePath);
		await this.ensureParentDirectory(path);
		await this.app.vault.adapter.write(path, `${JSON.stringify(state, null, 2)}\n`);
	}

	async remove(filePath: string): Promise<void> {
		const path = statePathFor(filePath);
		const adapter = this.app.vault.adapter;
		if (await adapter.exists(path)) await adapter.remove(path);
	}

	async rename(oldPath: string, newPath: string): Promise<void> {
		const oldStatePath = statePathFor(oldPath);
		const newStatePath = statePathFor(newPath);
		if (oldStatePath === newStatePath) return;
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(oldStatePath)) || (await adapter.exists(newStatePath))) return;
		await this.ensureParentDirectory(newStatePath);
		try {
			await adapter.rename(oldStatePath, newStatePath);
		} catch {
			// A failed rename only means the lossless shortcut is unavailable;
			// both source files remain untouched.
		}
	}

	private async ensureParentDirectory(path: string): Promise<void> {
		const adapter = this.app.vault.adapter;
		const parts = path.split('/').slice(0, -1);
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			if (!(await adapter.exists(current))) await adapter.mkdir(current);
		}
	}
}
