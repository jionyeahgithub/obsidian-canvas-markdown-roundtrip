import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = join(root, 'tests', 'fixtures', 'e2e');
const target = resolve(root, 'test-vault');
const pluginTarget = join(target, '.obsidian', 'plugins', 'canvas-markdown-roundtrip');

if (basename(target) !== 'test-vault' || dirname(target) !== root) {
	throw new Error(`Refusing to reset unexpected test-vault path: ${target}`);
}
if (!existsSync(join(root, 'main.js'))) {
	throw new Error('Build the plugin first with "npm run build".');
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(fixture, target, { recursive: true });
mkdirSync(pluginTarget, { recursive: true });
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	cpSync(join(root, file), join(pluginTarget, file));
}
mkdirSync(join(target, '.obsidian'), { recursive: true });
writeFileSync(
	join(target, '.obsidian', 'community-plugins.json'),
	`${JSON.stringify(['canvas-markdown-roundtrip'], null, 2)}\n`,
);
writeFileSync(
	join(target, '.obsidian', 'core-plugins.json'),
	`${JSON.stringify(
		{
			'file-explorer': true,
			'global-search': true,
			switcher: true,
			'command-palette': true,
			canvas: true,
			'outline': true,
		},
		null,
		2,
	)}\n`,
);
writeFileSync(
	join(target, '.obsidian', 'app.json'),
	`${JSON.stringify({ alwaysUpdateLinks: true, newLinkFormat: 'shortest' }, null, 2)}\n`,
);

// Keep a marker the CLI verification script can assert before taking actions.
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
console.log(`Prepared ${target} with ${manifest.id} ${manifest.version}.`);
