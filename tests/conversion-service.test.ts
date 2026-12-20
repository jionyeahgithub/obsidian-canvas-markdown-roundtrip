import type { TFile } from 'obsidian';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConversionService } from '../src/conversion-service';
import type { CanvasMarkdownSettings } from '../src/settings';
import { DEFAULT_SETTINGS } from '../src/settings';
import { statePathFor } from '../src/bridge-state';

class FakeFile {
	constructor(readonly path: string) {}
	get basename(): string {
		return this.path.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '';
	}
	get extension(): string {
		return this.path.split('.').pop() ?? '';
	}
}

class FakeVault {
	files = new Map<string, string>();
	opened: string[] = [];
	adapter = {
		exists: async (path: string): Promise<boolean> => this.files.has(path),
		read: async (path: string): Promise<string> => {
			const value = this.files.get(path);
			if (value === undefined) throw new Error(`missing file ${path}`);
			return value;
		},
		write: async (path: string, value: string): Promise<void> => {
			this.files.set(path, value);
		},
		mkdir: async (): Promise<void> => undefined,
		remove: async (path: string): Promise<void> => {
			this.files.delete(path);
		},
		rename: async (from: string, to: string): Promise<void> => {
			const value = this.files.get(from);
			if (value === undefined) throw new Error(`missing file ${from}`);
			this.files.delete(from);
			this.files.set(to, value);
		},
	};
	process = async (file: FakeFile, fn: (data: string) => string): Promise<string> => {
		const next = fn(this.files.get(file.path) ?? '');
		this.files.set(file.path, next);
		return next;
	};
	create = async (path: string, value: string): Promise<FakeFile> => {
		this.files.set(path, value);
		return new FakeFile(path);
	};
	getFileByPath = (path: string): FakeFile | null =>
		this.files.has(path) ? new FakeFile(path) : null;
	read = async (file: FakeFile): Promise<string> => {
		const value = this.files.get(file.path);
		if (value === undefined) throw new Error(`missing file ${file.path}`);
		return value;
	};
}

function setup(settingsOverride: Partial<CanvasMarkdownSettings> = {}) {
	const vault = new FakeVault();
	const settings = { ...DEFAULT_SETTINGS, preserveRoundTripData: true, ...settingsOverride };
	const app = {
		vault,
		workspace: {
			getLeaf: () => ({
				openFile: async (file: { path: string }) => {
					vault.opened.push(file.path);
				},
			}),
		},
	};
	const service = new ConversionService(app as never, () => settings);
	return { app, vault, settings, service };
}

function fakeFile(path: string): TFile {
	return new FakeFile(path) as unknown as TFile;
}

const CANVAS = JSON.stringify(
	{
		nodes: [
			{ id: 'root', type: 'text', text: 'Root', x: 0, y: 0, width: 300, height: 100 },
			{ id: 'child', type: 'text', text: 'Child', x: 500, y: 0, width: 300, height: 100 },
		],
		edges: [{ id: 'e', fromNode: 'root', toNode: 'child', label: 'next' }],
	},
	null,
	'\t',
);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('ConversionService and hidden round-trip state', () => {
	it('creates the target, stores state outside the documents, and restores unedited pairs exactly', async () => {
		const { vault, service } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(sourceCanvas.path, CANVAS);

		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.direction).toBe('canvas-to-markdown');
		expect(prepared.targetPath).toBe('board.md');
		expect(prepared.restoredSnapshot).toBe(false);
		expect(prepared.outputText).toContain('Root');
		expect(prepared.outputText).not.toContain('canvas-markdown-roundtrip');
		await service.commit(prepared);
		expect(vault.files.get('board.md')).toBe(prepared.outputText);
		expect(vault.opened).toEqual(['board.md']);

		const sidecar = vault.files.get(statePathFor('board.canvas'));
		expect(sidecar).toBeDefined();
		expect(JSON.parse(sidecar ?? '{}')).toMatchObject({ version: 1, canvas: CANVAS });

		const sourceMarkdown = fakeFile('board.md');
		const back = await service.prepare(sourceMarkdown);
		expect(back.restoredSnapshot).toBe(true);
		expect(back.identical).toBe(true);
		expect(back.outputText).toBe(CANVAS);
	});

	it('falls back to a clean deterministic conversion when the Markdown was edited', async () => {
		const { vault, service } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(sourceCanvas.path, CANVAS);
		await service.commit(await service.prepare(sourceCanvas));
		const edited = `${vault.files.get('board.md') ?? ''}\n## Added section\n\nNew words.\n`;
		vault.files.set('board.md', edited);

		const editedToCanvas = await service.prepare(fakeFile('board.md'));
		expect(editedToCanvas.restoredSnapshot).toBe(false);
		expect(editedToCanvas.restoredSnapshot).toBe(false);
		expect(editedToCanvas.outputText).toContain('Added section');
		expect(editedToCanvas.outputText).toContain('New words.');
		await service.commit(editedToCanvas);
		const saved = JSON.parse(vault.files.get('board.canvas') ?? '{}') as { nodes: unknown[] };
		expect(saved.nodes).toHaveLength(3);
	});

	it('uses the snapshot of an unchanged source even when the target was edited', async () => {
		const { vault, service } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(sourceCanvas.path, CANVAS);
		await service.commit(await service.prepare(sourceCanvas));
		vault.files.set('board.md', '# Different edited document\n\n## Only this\n');

		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.restoredSnapshot).toBe(true);
		expect(prepared.targetText).toContain('Different edited document');
		expect(prepared.outputText).toContain('## Child');
		expect(prepared.identical).toBe(false);
	});

	it('recognises an Obsidian-normalized Canvas as unchanged', async () => {
		const { vault, service } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		const withFileNode = JSON.stringify({
			nodes: [
				{ id: 'a', type: 'text', text: 'A', x: 0, y: 0, width: 300, height: 100 },
				{
					id: 'file',
					type: 'file',
					file: 'picture.png',
					x: 400,
					y: 0,
					width: 360,
					height: 180,
				},
			],
			edges: [],
		}, null, 2);
		vault.files.set(sourceCanvas.path, withFileNode);
		await service.commit(await service.prepare(sourceCanvas));
		const normalized = JSON.stringify({
			nodes: [
				{ id: 'a', type: 'text', text: 'A', x: 0, y: 0, width: 300, height: 100 },
				{
					id: 'file',
					type: 'file',
					file: 'picture.png',
					x: 400,
					y: 0,
					width: 320,
					height: 180,
				},
			],
			edges: [],
		});
		vault.files.set(sourceCanvas.path, normalized);
		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.restoredSnapshot).toBe(true);
	});

	it('does not use a snapshot after conversion settings change', async () => {
		const { vault, service, settings } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(sourceCanvas.path, CANVAS);
		await service.commit(await service.prepare(sourceCanvas));
		settings.includeConnections = false;
		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.restoredSnapshot).toBe(false);
		expect(prepared.outputText).not.toContain('→ [Child]');
	});

	it('invalidates a pre-v2 clean-format snapshot after the Canvas text encoding upgrade', async () => {
		const { vault, service } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(
			sourceCanvas.path,
			JSON.stringify({
				nodes: [
					{
						id: 'rich',
						type: 'text',
						text: '# Heading\n\n## Nested\n\nBody **bold**.',
						x: 0,
						y: 0,
						width: 300,
						height: 100,
					},
				],
				edges: [],
			}),
		);
		await service.commit(await service.prepare(sourceCanvas));
		const statePath = statePathFor('board.canvas');
		const legacyState = JSON.parse(vault.files.get(statePath) ?? '{}') as {
			signature: string;
		};
		const legacySignature = JSON.parse(legacyState.signature) as Record<string, unknown>;
		delete legacySignature.format;
		legacyState.signature = JSON.stringify(legacySignature);
		vault.files.set(statePath, JSON.stringify(legacyState));

		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.restoredSnapshot).toBe(false);
		expect(prepared.outputText).toContain('> [!canvas-card]');
	});

	it('can disable state writes and removes stale state on the next successful commit', async () => {
		const { vault, service, settings } = setup();
		const sourceCanvas = fakeFile('board.canvas');
		vault.files.set(sourceCanvas.path, CANVAS);
		await service.commit(await service.prepare(sourceCanvas));
		expect(vault.files.has(statePathFor('board.canvas'))).toBe(true);
		settings.preserveRoundTripData = false;
		const prepared = await service.prepare(sourceCanvas);
		expect(prepared.restoredSnapshot).toBe(false);
		await service.commit(prepared);
		expect(vault.files.has(statePathFor('board.canvas'))).toBe(false);
	});
});
