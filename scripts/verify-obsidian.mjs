import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/*
 * Real-app end-to-end verification.
 *
 * Prerequisites:
 *   1. Obsidian 1.13+ is running with its official CLI enabled.
 *   2. This vault is open in Obsidian: ./test-vault
 *   3. Run: npm run test:obsidian
 *
 * The script resets only ./test-vault (generated, gitignored) and exports
 * screenshots plus a machine-readable report into ./artifacts/obsidian.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vaultRoot = join(root, 'test-vault');
const artifacts = join(root, 'artifacts', 'obsidian');
const vaultName = process.env.OBSIDIAN_TEST_VAULT ?? 'test-vault';
const cliBinary =
	process.env.OBSIDIAN_CLI ?? '/Applications/Obsidian.app/Contents/MacOS/obsidian-cli';

mkdirSync(artifacts, { recursive: true });

function cli(...args) {
	const result = spawnSync(cliBinary, [`vault=${vaultName}`, ...args], {
		encoding: 'utf8',
		maxBuffer: 32 * 1024 * 1024,
	});
	if (result.error) throw result.error;
	if (result.status !== 0) {
		throw new Error(`Obsidian CLI failed (${result.status}): ${result.stderr || result.stdout}`);
	}
	return result.stdout.trim();
}

function evaluate(code) {
	const output = cli('eval', `code=${code}`);
	const marker = output.indexOf('=> ');
	if (marker < 0) throw new Error(`Unexpected eval output:\n${output}`);
	const payload = output.slice(marker + 3).trim();
	return JSON.parse(payload);
}

function sleep(ms) {
	return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

async function waitFor(predicate, label, timeout = 15000) {
	const start = Date.now();
	while (Date.now() - start < timeout) {
		try {
			if (await predicate()) return;
		} catch {
			// The vault index or DOM may be between states; poll again.
		}
		await sleep(100);
	}
	throw new Error(`Timed out waiting for ${label}`);
}

const assertions = [];
function check(name, condition, detail = '') {
	if (!condition) throw new Error(`Assertion failed: ${name}${detail ? `\n${detail}` : ''}`);
	assertions.push({ name, detail, passedAt: new Date().toISOString() });
	console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

function fsText(relativePath) {
	return readFileSync(join(vaultRoot, relativePath), 'utf8');
}

function sha256(value) {
	return createHash('sha256').update(value).digest('hex');
}

function normalizedCanvas(jsonText) {
	const parsed = JSON.parse(jsonText);
	for (const node of parsed.nodes ?? []) {
		// Obsidian may snap file/link node box sizes to their rendered aspect.
		if (node.type === 'file' || node.type === 'link') {
			delete node.width;
			delete node.height;
		}
	}
	parsed.nodes = [...(parsed.nodes ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
	parsed.edges = [...(parsed.edges ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
	const canonical = (value) => {
		if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
		if (value && typeof value === 'object') {
			return `{${Object.keys(value)
				.sort()
				.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
				.join(',')}}`;
		}
		return JSON.stringify(value) ?? 'null';
	};
	return canonical(parsed);
}

function screenshot(name) {
	const path = join(artifacts, name);
	cli('dev:screenshot', `path=${path}`);
	return path;
}

async function modalInfo() {
	return evaluate(`JSON.stringify((()=>{
		const modal=document.querySelector('.canvas-markdown-roundtrip-modal');
		if(!modal)return {present:false};
		return {
			present:true,
			title:modal.querySelector('.modal-title')?.textContent??'',
			summary:modal.querySelector('.cmr-summary')?.textContent??'',
			target:modal.querySelector('.cmr-target')?.textContent??'',
			infos:Array.from(modal.querySelectorAll('.cmr-info')).map(x=>x.textContent??''),
			warnings:Array.from(modal.querySelectorAll('.cmr-warnings li')).map(x=>x.textContent??''),
			overwrite:modal.querySelector('.cmr-warning')?.textContent??null,
			buttons:Array.from(modal.querySelectorAll('.cmr-footer button')).map(x=>({text:x.textContent??'',cls:x.className})),
			preview:modal.querySelector('.cmr-preview')?.textContent??'',
			hasPreview:!!modal.querySelector('.cmr-preview')
		};
	})())`);
}

async function clickModalButton(selector) {
	const clicked = evaluate(`JSON.stringify((()=>{const b=document.querySelector('.canvas-markdown-roundtrip-modal ${selector}');if(!b)return {clicked:false};b.click();return {clicked:true,text:b.textContent??''}})())`);
	check(`Clicked modal control ${selector}`, clicked.clicked, clicked.text);
}

async function openFile(path) {
	const opened = cli('open', `path=${path}`, 'newtab');
	await sleep(600);
	const initial = evaluate(`JSON.stringify({active:app.workspace.getActiveFile()?.path??null})`);
	if (initial.active === path) return;
	console.log(`Open command reported: ${opened}; active is ${String(initial.active)}; waiting…`);
	await waitFor(
		() => evaluate(`JSON.stringify({active:app.workspace.getActiveFile()?.path??null})`).active === path,
		`active file ${path}`,
	);
}

const report = {
	startedAt: new Date().toISOString(),
	obsidianVersion: '',
	pluginVersion: '',
	assertions,
	screenshots: [],
	hashes: {},
	errors: '',
};

try {
	report.obsidianVersion = cli('version');
	check('Obsidian CLI is enabled', /^\d+\.\d+\.\d+/.test(report.obsidianVersion), report.obsidianVersion);
	// A full window reload clears leaf caches from a previous run and loads the
	// freshly copied build from .obsidian/plugins/canvas-markdown-roundtrip.
	cli('reload');
	await sleep(2500);
	await waitFor(
		() => evaluate(`JSON.stringify({vault:app.vault.getName()})`).vault === vaultName,
		'Obsidian window reload',
		60000,
	);
	if (!evaluate(`JSON.stringify({loaded:!!app.plugins.plugins['canvas-markdown-roundtrip']})`).loaded) {
		cli('plugin:enable', 'id=canvas-markdown-roundtrip', 'filter=community');
		await sleep(800);
	}

	const environment = evaluate(`JSON.stringify({
		vault:app.vault.getName(),
		plugin:!!app.plugins.plugins['canvas-markdown-roundtrip'],
		enabled:app.plugins.enabledPlugins.has('canvas-markdown-roundtrip'),
		commands:Object.keys(app.commands.commands).filter(x=>x.includes('canvas-markdown-roundtrip'))
	})`);
	check('CLI targets the generated test vault', environment.vault === 'test-vault', environment.vault);
	check('Canvas Markdown Roundtrip is loaded in Obsidian', environment.plugin);
	check('Plugin is enabled', environment.enabled);
	check('All three plugin commands are registered', environment.commands.length === 3, environment.commands.join(', '));
	const pluginInfo = cli('plugin', 'id=canvas-markdown-roundtrip').trim();
	report.pluginVersion =
		pluginInfo
			.split('\n')
			.find((line) => line.startsWith('version\t'))
			?.split('\t')[1]?.trim() ?? pluginInfo;

	// Put the test-vault window in front so dev:screenshot captures its modal.
	evaluate(`JSON.stringify((()=>{window.electron.remote.getCurrentWindow().focus();return {ok:true}})())`);
	await sleep(300);
	const prefs = evaluate(`(async()=>{
		const p=app.plugins.plugins['canvas-markdown-roundtrip'];
		p.settings.openAfterConverting=false;
		await p.saveSettings();
		return JSON.stringify({openAfter:p.settings.openAfterConverting,preserve:p.settings.preserveRoundTripData});
	})()`);
	check('Plugin settings save through Obsidian', prefs.openAfter === false && prefs.preserve === true, JSON.stringify(prefs));
	cli('dev:errors', 'clear');

	// --- 1. Canvas -> Markdown: preview, confirm, write, clean output.
	await openFile('demo.canvas');
	evaluate(`JSON.stringify((()=>{const c=app.workspace.activeLeaf.view.canvas;c.zoomToBbox({minX:-80,minY:-80,maxX:1460,maxY:700});return {ok:true}})())`);
	await sleep(1200);
	report.screenshots.push(screenshot('01-demo-canvas.png'));
	const canvasReady = evaluate(`JSON.stringify({
		view:app.workspace.activeLeaf.view.getViewType(),
		placeholders:app.workspace.activeLeaf.view.contentEl.querySelectorAll('.canvas-node-placeholder').length,
		text:Array.from(app.workspace.activeLeaf.view.contentEl.querySelectorAll('.canvas-node')).map(x=>x.innerText).join('\\n').slice(0,500)
	})`);
	check('Canvas view renders its cards in Obsidian', canvasReady.view === 'canvas' && canvasReady.placeholders === 0 && canvasReady.text.includes('Why it works'), `placeholders=${canvasReady.placeholders}`);

	cli('command', 'id=canvas-markdown-roundtrip:canvas-to-markdown');
	await waitFor(async () => (await modalInfo()).present, 'Canvas to Markdown preview modal');
	const preview1 = await modalInfo();
	check('Preview modal opens in the real app', preview1.title.includes('Canvas') && preview1.title.includes('Markdown'), preview1.title);
	check('Preview has conversion stats and target path', preview1.summary.includes('6') && preview1.target.includes('demo.md'), `${preview1.summary} | ${preview1.target}`);
	check('Preview contains clean Markdown', preview1.preview.startsWith('# demo\n') && preview1.preview.includes('- → [Why it works](#why-it-works) — explains'));
	check(
		'Preview uses an explicit canvas-card container for Markdown stored inside a Canvas text card',
		preview1.preview.includes(
			'## Canvas Markdown Roundtrip\n\n> [!canvas-card]\n> # Canvas Markdown Roundtrip',
		),
	);
	check('Preview contains no lossless-state junk', !preview1.preview.includes('canvasMarkdownRoundtrip') && !preview1.preview.includes('<!--') && !preview1.preview.includes('\u0000'));
	check('Preview reports no warnings for the valid Canvas', preview1.warnings.length === 0, JSON.stringify(preview1.warnings));
	report.screenshots.push(screenshot('02-canvas-to-markdown-preview.png'));

	await clickModalButton('.cmr-footer button.mod-cta');
	await waitFor(() => existsSync(join(vaultRoot, 'demo.md')), 'demo.md to be written');
	await waitFor(async () => !(await modalInfo()).present, 'preview modal to close');
	check('Written Markdown equals the preview exactly', fsText('demo.md') === preview1.preview);
	check('Hidden round-trip sidecar is created', existsSync(join(vaultRoot, '.canvas-markdown-roundtrip', 'demo.json')));
	const afterCanvasToMarkdown = evaluate(`JSON.stringify({active:app.workspace.getActiveFile()?.path??null})`);
	check('Conversion respects the disabled open-after setting', afterCanvasToMarkdown.active === 'demo.canvas', afterCanvasToMarkdown.active);
	const state1 = JSON.parse(fsText('.canvas-markdown-roundtrip/demo.json'));
	check('Sidecar stores the exact Markdown and a semantically equal Canvas', state1.markdown === fsText('demo.md') && normalizedCanvas(state1.canvas) === normalizedCanvas(fsText('demo.canvas')));
	report.hashes.markdownAfterForward = sha256(fsText('demo.md'));
	report.hashes.canvasBeforeRestore = sha256(state1.canvas);

	// --- 2. Reading view: in-memory anchor bridge + actual link click.
	await openFile('demo.md');
	const mode = evaluate(`JSON.stringify({mode:app.workspace.activeLeaf.view.getMode?.()??''})`).mode;
	if (mode !== 'preview') cli('command', 'id=markdown:toggle-preview');
	await waitFor(
		() =>
			evaluate(`JSON.stringify({
				ready:Array.from(app.workspace.activeLeaf.view.contentEl.querySelectorAll('a.internal-link'))
					.some(a=>a.textContent==='Why it works'&&a.closest('li'))
			})`).ready,
		'reading view connection links to render',
	);
	const rendered = evaluate(`JSON.stringify((()=>{
		const root=app.workspace.activeLeaf.view.contentEl;
		const links=Array.from(root.querySelectorAll('a.internal-link'));
		const target=links.find(a=>a.textContent==='Why it works'&&a.closest('li')&&a.getBoundingClientRect().top>0);
		const sc=root.querySelector('.markdown-preview-view');
		if(sc)sc.scrollTop=0;
		return {
			mode:app.workspace.activeLeaf.view.getMode?.(),
			callout:!!root.querySelector('.callout[data-callout="canvas-group"]'),
			cardCallouts:root.querySelectorAll('.callout[data-callout="canvas-card"]').length,
			targetHref:target?.getAttribute('href')??null,
			targetDataHref:target?.getAttribute('data-href')??null,
			h1:Array.from(root.querySelectorAll('h1')).map(h=>h.textContent)
		};
	})())`);
	check('Reading view renders the group as a native callout', rendered.callout);
	check('Reading view renders card-local Markdown in canvas-card callouts', rendered.cardCallouts > 0, String(rendered.cardCallouts));
	check('Reading view rewrites slug links to Obsidian heading targets', rendered.targetHref === '#Why it works' && rendered.targetDataHref === '#Why it works', `${rendered.targetHref} | ${rendered.targetDataHref}`);
	report.screenshots.push(screenshot('03-reading-view.png'));

	const clickResult = evaluate(`(async()=>{
		const root=app.workspace.activeLeaf.view.contentEl;
		const sc=root.querySelector('.markdown-preview-view');
		sc.scrollTop=0;
		await new Promise(r=>setTimeout(r,100));
		const link=Array.from(root.querySelectorAll('a.internal-link')).find(a=>a.textContent==='Why it works'&&a.closest('li')&&a.getBoundingClientRect().top>0);
		const before=Math.round(sc.scrollTop);
		link.click();
		await new Promise(r=>setTimeout(r,700));
		const heading=Array.from(root.querySelectorAll('h2')).find(h=>h.textContent==='Why it works');
		return JSON.stringify({before,after:Math.round(sc.scrollTop),headingTop:Math.round(heading.getBoundingClientRect().top)});
	})()`);
	check('A generated connection link navigates to its heading in Obsidian', clickResult.before === 0 && clickResult.after > 300 && clickResult.headingTop >= 0 && clickResult.headingTop < 250, JSON.stringify(clickResult));

	// --- 3. Markdown -> Canvas: delete target, restore exact snapshot.
	const canvasBytes = Buffer.from(state1.canvas, 'utf8');
	const deleted = evaluate(`(async()=>{
		const f=app.vault.getAbstractFileByPath('demo.canvas');
		await app.vault.delete(f,true);
		return JSON.stringify({gone:app.vault.getAbstractFileByPath('demo.canvas')===null});
	})()`);
	check('Test Canvas can be deleted through Obsidian', deleted.gone && !existsSync(join(vaultRoot, 'demo.canvas')));
	cli('command', 'id=canvas-markdown-roundtrip:markdown-to-canvas');
	await waitFor(async () => (await modalInfo()).present, 'Markdown to Canvas preview modal');
	const preview2 = await modalInfo();
	check('Reverse preview announces snapshot restoration', preview2.infos.some((text) => text.includes('逐字节') || text.includes('byte')), preview2.infos.join(' | '));
	check('Recreated target has no overwrite warning', preview2.overwrite === null);
	report.screenshots.push(screenshot('04-markdown-to-canvas-restore-preview.png'));
	await clickModalButton('.cmr-footer button.mod-cta');
	await waitFor(() => existsSync(join(vaultRoot, 'demo.canvas')), 'demo.canvas to be restored');
	await waitFor(async () => !(await modalInfo()).present, 'restore modal to close');
	const restoredCanvasBytes = readFileSync(join(vaultRoot, 'demo.canvas'));
	check('Unedited Markdown restores the Canvas byte for byte', Buffer.compare(canvasBytes, restoredCanvasBytes) === 0, sha256(restoredCanvasBytes));
	report.hashes.canvasAfterRestore = sha256(restoredCanvasBytes);

	// --- 4. Existing target needs an explicit replacement confirmation.
	evaluate(`(async()=>{
		const f=app.vault.getAbstractFileByPath('demo.md');
		await app.vault.append(f,'\\n## Hand-added section\\n\\nThis text exists only in the Markdown target.\\n');
		return JSON.stringify({ok:true});
	})()`);
	await waitFor(() => fsText('demo.md').includes('Hand-added section'), 'edited Markdown target');
	await openFile('demo.canvas');
	cli('command', 'id=canvas-markdown-roundtrip:canvas-to-markdown');
	await waitFor(async () => (await modalInfo()).present, 'overwrite confirmation modal');
	const preview3 = await modalInfo();
	check('Different existing target triggers an explicit warning', preview3.overwrite !== null && preview3.overwrite.length > 0, preview3.overwrite ?? '');
	check('Overwrite confirmation uses a distinct warning button', preview3.buttons.some((button) => button.cls.includes('mod-warning')), JSON.stringify(preview3.buttons));
	check('Regenerated preview does not include the edited target-only text', !preview3.preview.includes('Hand-added section'));
	report.screenshots.push(screenshot('05-overwrite-warning.png'));
	await clickModalButton('.cmr-footer button.mod-warning');
	await waitFor(() => !fsText('demo.md').includes('Hand-added section'), 'target replacement');
	check('Confirmed replacement overwrites the previous Markdown', fsText('demo.md') === preview3.preview);
	check('Replacement target still contains no state junk', !fsText('demo.md').includes('canvasMarkdownRoundtrip'));

	// --- 5. Plain Markdown outline with frontmatter: warnings and generated Canvas metadata.
	await openFile('field-notes.md');
	cli('command', 'id=canvas-markdown-roundtrip:markdown-to-canvas');
	await waitFor(async () => (await modalInfo()).present, 'plain Markdown preview modal');
	const preview4 = await modalInfo();
	check('Plain Markdown produces a preview with two actionable warnings', preview4.warnings.length === 2, preview4.warnings.join(' | '));
	check('Plain Markdown preview contains an edge and no stale target', preview4.summary.includes('1') && preview4.target.includes('field-notes.canvas'));
	report.screenshots.push(screenshot('06-field-notes-warnings-preview.png'));
	await clickModalButton('.cmr-footer button.mod-cta');
	await waitFor(() => existsSync(join(vaultRoot, 'field-notes.canvas')), 'field-notes.canvas to be created');
	await waitFor(async () => !(await modalInfo()).present, 'Markdown preview modal to close');
	const generated = JSON.parse(fsText('field-notes.canvas'));
	check('Generated Canvas is spec-shaped and has the expected structure', Array.isArray(generated.nodes) && generated.nodes.length === 3 && generated.edges.length === 1, `nodes=${generated.nodes.length}, edges=${generated.edges.length}`);
	check('Generated Canvas records Markdown section order invisibly', generated.canvasMarkdownRoundtrip?.version === 1 && generated.canvasMarkdownRoundtrip.order?.length === 3, JSON.stringify(generated.canvasMarkdownRoundtrip));
	check('Generated Canvas nodes are deterministic and valid', generated.nodes.every((node) => Number.isInteger(node.x) && Number.isInteger(node.y) && node.width > 0 && node.height > 0));
	report.hashes.fieldNotesMarkdownBefore = sha256(fsText('field-notes.md'));

	await openFile('field-notes.canvas');
	const metadataSurvived = JSON.parse(fsText('field-notes.canvas')).canvasMarkdownRoundtrip;
	check('Obsidian preserves the top-level order metadata', metadataSurvived?.order?.length === 3);
	evaluate(`JSON.stringify((()=>{const c=app.workspace.activeLeaf.view.canvas;c.zoomToBbox({minX:-80,minY:-80,maxX:1100,maxY:720});return {ok:true}})())`);
	await sleep(1200);
	report.screenshots.push(screenshot('07-generated-field-notes-canvas.png'));
	cli('command', 'id=canvas-markdown-roundtrip:canvas-to-markdown');
	await waitFor(async () => (await modalInfo()).present, 'field-notes round-trip preview');
	const preview5 = await modalInfo();
	check('Return conversion identifies the unchanged pair as identical', preview5.overwrite === null && preview5.buttons.length === 1, JSON.stringify(preview5.buttons));
	await clickModalButton('.cmr-footer button.mod-cta');
	await waitFor(async () => !(await modalInfo()).present, 'field-notes preview to close');
	check('Original frontmatter and H1 survive the full round trip untouched', sha256(fsText('field-notes.md')) === report.hashes.fieldNotesMarkdownBefore);

	// --- 6. Card-local Markdown fidelity without a snapshot.
	const richOriginal = JSON.parse(fsText('rich-markdown.canvas'));
	const expectedRichTexts = richOriginal.nodes
		.filter((node) => node.type === 'text')
		.map((node) => node.text);
	evaluate(`(async()=>{
		const p=app.plugins.plugins['canvas-markdown-roundtrip'];
		p.settings.preserveRoundTripData=false;
		await p.saveSettings();
		return JSON.stringify({preserve:p.settings.preserveRoundTripData});
	})()`);
	await openFile('rich-markdown.canvas');
	cli('command', 'id=canvas-markdown-roundtrip:canvas-to-markdown');
	await waitFor(async () => (await modalInfo()).present, 'rich Markdown fidelity preview modal');
	const preview6 = await modalInfo();
	check(
		'Canvas text starting with H1 keeps its original Markdown inside a canvas-card',
		preview6.preview.includes(
			'## H1 in a card\n\n> [!canvas-card]\n> # H1 in a card\n>\n> ## Nested heading',
		),
	);
	check(
		'Nested heading levels inside the card are not shifted and the literal list is retained',
		preview6.preview.includes('> ## Nested heading') &&
			!preview6.preview.includes('> ### Nested heading') &&
			preview6.preview.includes('> - item one\n> - item two'),
	);
	check(
		'A connection-looking line inside a card stays quoted content and is not an edge',
		preview6.preview.includes('> - → [Fake](#fake)') &&
			!preview6.preview.includes('\n- → [Fake]'),
	);
	check(
		'Embed-looking and padded text stays a text card and leading/trailing spaces survive',
		preview6.preview.includes('> ![[attachments/sketch.svg]]') &&
			preview6.preview.includes('>   padded text  '),
	);
	check('Rich Markdown fidelity conversion has no warnings', preview6.warnings.length === 0, preview6.warnings.join(' | '));
	report.screenshots.push(screenshot('08-rich-markdown-preview.png'));
	await clickModalButton('.cmr-footer button.mod-cta');
	await waitFor(() => existsSync(join(vaultRoot, 'rich-markdown.md')), 'rich-markdown.md to be written');
	await waitFor(async () => !(await modalInfo()).present, 'rich Markdown preview to close');
	const richMarkdownFirst = fsText('rich-markdown.md');
	check('The generated Markdown resumes the exact text-card fidelity rules', richMarkdownFirst === preview6.preview);

	await openFile('rich-markdown.md');
	const richMode = evaluate(`JSON.stringify({mode:app.workspace.activeLeaf.view.getMode?.()??''})`).mode;
	if (richMode !== 'preview') cli('command', 'id=markdown:toggle-preview');
	await sleep(700);
	const richRendering = evaluate(`JSON.stringify((()=>{
		const root=app.workspace.activeLeaf.view.contentEl;
		const cards=Array.from(root.querySelectorAll('.callout[data-callout="canvas-card"]'));
		const rich=cards.find(c=>c.querySelector('h1'));
		return {
			count:cards.length,
			h1:rich?.querySelector('h1')?.textContent??null,
			h2:Array.from(rich?.querySelectorAll('h2')??[]).map(x=>x.textContent),
			items:rich?.querySelectorAll('li').length??0
		};
	})())`);
	check(
		'Obsidian renders the Canvas card content as a native callout with its heading levels and list',
		richRendering.count >= 5 &&
			richRendering.h1 === 'H1 in a card' &&
			richRendering.h2.includes('Nested heading') &&
			richRendering.items === 2,
		JSON.stringify(richRendering),
	);
	report.screenshots.push(screenshot('09-rich-markdown-reading-view.png'));

	cli('command', 'id=canvas-markdown-roundtrip:markdown-to-canvas');
	await waitFor(async () => (await modalInfo()).present, 'rich Markdown deterministic round-trip preview');
	const preview7 = await modalInfo();
	check('Deterministic return warns before replacing the original Canvas', preview7.overwrite !== null);
	await clickModalButton('.cmr-footer button.mod-warning');
	await waitFor(
		() => fsText('rich-markdown.canvas').includes('"canvasMarkdownRoundtrip"'),
		'rich-markdown.canvas to be rebuilt',
	);
	await waitFor(async () => !(await modalInfo()).present, 'rich Markdown return preview to close');
	const richReturned = JSON.parse(fsText('rich-markdown.canvas'));
	const returnedRichTexts = richReturned.nodes
		.filter((node) => node.type === 'text')
		.map((node) => node.text);
	check(
		'Every Markdown-in-Canvas text payload returns exactly without using a snapshot',
		JSON.stringify(returnedRichTexts) === JSON.stringify(expectedRichTexts),
		JSON.stringify(returnedRichTexts),
	);
	check(
		'No literal connection-looking text became an edge: exactly the original edge remains',
		richReturned.edges.length === 1 &&
			richReturned.edges[0]?.label === 'explains' &&
			richReturned.nodes.every((node) => node.type === 'text'),
		JSON.stringify(richReturned.edges),
	);
	check(
		'All embedded-looking text stayed literal text after the real-app round trip',
		!richReturned.nodes.some((node) => node.type === 'file' || node.type === 'link'),
	);
	evaluate(`(async()=>{
		const p=app.plugins.plugins['canvas-markdown-roundtrip'];
		p.settings.preserveRoundTripData=true;
		await p.saveSettings();
		return JSON.stringify({preserve:p.settings.preserveRoundTripData});
	})()`);

	report.errors = cli('dev:errors');
	check('Obsidian reports no captured JavaScript errors', report.errors === 'No errors captured.', report.errors);
	report.finishedAt = new Date().toISOString();
	writeFileSync(join(artifacts, 'e2e-report.json'), `${JSON.stringify(report, null, 2)}\n`);
	console.log(`\nSaved ${assertions.length} passing checks and ${report.screenshots.length} screenshots to artifacts/obsidian/.`);
} catch (error) {
	report.finishedAt = new Date().toISOString();
	report.failure = error instanceof Error ? error.stack : String(error);
	try {
		report.errors = cli('dev:errors');
	} catch {
		// Keep the original failure as the primary report.
	}
	writeFileSync(join(artifacts, 'e2e-report.json'), `${JSON.stringify(report, null, 2)}\n`);
	console.error(error);
	process.exitCode = 1;
}
