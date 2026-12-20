import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (manifest.version !== packageJson.version) {
	throw new Error('manifest.json and package.json versions differ; run the release version bump first.');
}
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	if (!existsSync(join(root, file))) throw new Error(`Missing built file: ${file}`);
}

const releaseDir = join(root, 'artifacts', 'release');
const bundleDir = join(releaseDir, manifest.id);
rmSync(releaseDir, { recursive: true, force: true });
mkdirSync(bundleDir, { recursive: true });
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	copyFileSync(join(root, file), join(releaseDir, file));
	copyFileSync(join(root, file), join(bundleDir, file));
}

const zipName = `${manifest.id}-${manifest.version}.zip`;
const zipPath = join(releaseDir, zipName);
execFileSync('zip', ['-q', '-r', zipPath, manifest.id], { cwd: releaseDir });
rmSync(bundleDir, { recursive: true, force: true });

const checksums = ['main.js', 'manifest.json', 'styles.css', zipName]
	.map((name) => {
		const digest = createHash('sha256').update(readFileSync(join(releaseDir, name))).digest('hex');
		return `${digest}  ${name}`;
	})
	.join('\n');
writeFileSync(join(releaseDir, 'SHA256SUMS.txt'), `${checksums}\n`);
writeFileSync(
	join(releaseDir, 'RELEASE.json'),
	`${JSON.stringify(
		{
			id: manifest.id,
			name: manifest.name,
			version: manifest.version,
			minAppVersion: manifest.minAppVersion,
			assets: ['main.js', 'manifest.json', 'styles.css'],
			zip: zipName,
		},
		null,
		2,
	)}\n`,
);
console.log(`Release assets for ${manifest.name} ${manifest.version}:`);
for (const name of ['main.js', 'manifest.json', 'styles.css', zipName, 'SHA256SUMS.txt']) {
	console.log(`  artifacts/release/${name}`);
}
