import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import process from 'node:process';
import {
	canvasToMarkdown,
	markdownToCanvas,
	parseCanvasText,
	validateCanvasDocument,
} from '../src/core';

interface CaseReport {
	case: string;
	file: string;
	inputBytes: number;
	nodeCount: number;
	edgeCount: number;
	groupCount: number;
	sections: number;
	connections: number;
	generatedNodes: number;
	generatedEdges: number;
	validGeneratedCanvas: boolean;
	canonicalIdempotent: boolean;
	contentPayloadsPreserved: boolean;
	cleanMarkdown: boolean;
	originalCanvasWarnings: number;
	reverseWarnings: number;
	elapsedMs: number;
}

function usage(): never {
	throw new Error(
		'Usage: npm run validate:vault -- /path/to/obsidian-vault [--report /path/report.json]',
	);
}

function walkCanvasFiles(root: string): string[] {
	const found: string[] = [];
	const stack = [root];
	while (stack.length > 0) {
		const directory = stack.pop()!;
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (entry.name.startsWith('.')) continue;
			const path = join(directory, entry.name);
			if (entry.isDirectory()) stack.push(path);
			else if (entry.isFile() && extname(entry.name).toLowerCase() === '.canvas') found.push(path);
		}
	}
	return found.sort();
}

const args = process.argv.slice(2);
const vaultArgument = args.find((argument) => !argument.startsWith('--') && !args[args.indexOf(argument) - 1]?.endsWith('--report'));
if (!vaultArgument) usage();
const vaultRoot = resolve(vaultArgument);
if (!existsSync(vaultRoot)) usage();
const reportIndex = args.indexOf('--report');
const reportPath = resolve(
	reportIndex >= 0 && args[reportIndex + 1]
		? args[reportIndex + 1]!
		: join(process.cwd(), 'artifacts', 'real-vault-validation.json'),
);

const canvasFiles = walkCanvasFiles(vaultRoot);
const beforeHash = createHash('sha256');
const cases: CaseReport[] = [];
let allValid = true;
let allIdempotent = true;
let allPayloadsPreserved = true;
let allClean = true;
let totalWarnings = 0;

for (const [index, path] of canvasFiles.entries()) {
	const started = performance.now();
	const raw = readFileSync(path);
	const originalText = raw.toString('utf8');
	beforeHash.update(path);
	beforeHash.update(raw);
	const parsed = parseCanvasText(originalText);
	if (!parsed.canvas) {
		throw new Error(`${path} is not a valid JSON Canvas file: ${parsed.errors.join(' ')}`);
	}
	const name = basename(path, '.canvas');
	const first = canvasToMarkdown(parsed.canvas, { documentTitle: name });
	const toCanvas = markdownToCanvas(first.markdown, { filename: name });
	const second = canvasToMarkdown(toCanvas.canvas, { documentTitle: name });
	const generatedValidation = validateCanvasDocument(toCanvas.canvas);
	const clean =
		!first.markdown.includes('canvasMarkdownRoundtrip') &&
		!first.markdown.includes('[object Object]') &&
		!first.markdown.includes('undefined') &&
		!first.markdown.includes('\u0000');
	const canonicalIdempotent = first.markdown === second.markdown;
	const payloads = (canvas: { nodes: Array<Record<string, unknown>> }): string[] =>
		canvas.nodes
			.filter((node) => ['text', 'file', 'link'].includes(String(node.type)))
			.map((node) => {
				if (node.type === 'text') return JSON.stringify(['text', node.text]);
				if (node.type === 'file') {
					return JSON.stringify(['file', node.file, node.subpath ?? null]);
				}
				return JSON.stringify(['link', node.url]);
			})
			.sort();
	const contentPayloadsPreserved =
		JSON.stringify(payloads(parsed.canvas)) === JSON.stringify(payloads(toCanvas.canvas));
	allValid &&= generatedValidation.valid;
	allIdempotent &&= canonicalIdempotent;
	allPayloadsPreserved &&= contentPayloadsPreserved;
	allClean &&= clean;
	totalWarnings += first.warnings.length + toCanvas.warnings.length;
	cases.push({
		case: `vault-case-${String(index + 1).padStart(2, '0')}`,
		file: path,
		inputBytes: raw.length,
		nodeCount: parsed.canvas.nodes.length,
		edgeCount: parsed.canvas.edges.length,
		groupCount: parsed.canvas.nodes.filter((node) => node.type === 'group').length,
		sections: first.stats.sections,
		connections: first.stats.connections,
		generatedNodes: toCanvas.canvas.nodes.length,
		generatedEdges: toCanvas.canvas.edges.length,
		validGeneratedCanvas: generatedValidation.valid,
		canonicalIdempotent,
		contentPayloadsPreserved,
		cleanMarkdown: clean,
		originalCanvasWarnings: first.warnings.length,
		reverseWarnings: toCanvas.warnings.length,
		elapsedMs: Math.round((performance.now() - started) * 10) / 10,
	});
	console.log(
		`${index + 1}/${canvasFiles.length}  nodes=${parsed.canvas.nodes.length} edges=${parsed.canvas.edges.length} groups=${first.stats.groups} valid=${generatedValidation.valid} idempotent=${canonicalIdempotent} clean=${clean}`,
	);
}

const afterHash = createHash('sha256');
for (const path of canvasFiles) {
	afterHash.update(path);
	afterHash.update(readFileSync(path));
}
const originalsUnchanged = beforeHash.digest('hex') === afterHash.digest('hex');
const totals = {
	canvases: cases.length,
	nodes: cases.reduce((sum, item) => sum + item.nodeCount, 0),
	edges: cases.reduce((sum, item) => sum + item.edgeCount, 0),
	groups: cases.reduce((sum, item) => sum + item.groupCount, 0),
	sections: cases.reduce((sum, item) => sum + item.sections, 0),
	connections: cases.reduce((sum, item) => sum + item.connections, 0),
	warnings: totalWarnings,
};
const report = {
	generatedAt: new Date().toISOString(),
	vaultRoot,
	privacy: 'Local verification only. Do not commit this report if the vault path or filenames are private.',
	totals,
	allGeneratedCanvasesValid: allValid,
	allCanonicalRoundTripsIdempotent: allIdempotent,
	allContentPayloadsPreserved: allPayloadsPreserved,
	allMarkdownOutputsFreeOfStateJunk: allClean,
	originalCanvasesUnchanged: originalsUnchanged,
	note:
		'This checks the pure core against real vault canvases. UI, preview, overwrite safeguards and byte-level snapshot restore are verified in Obsidian by scripts/verify-obsidian.mjs.',
	cases,
};
mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

console.log('\nSummary');
console.log(JSON.stringify(totals));
console.log({
	allGeneratedCanvasesValid: allValid,
	allCanonicalRoundTripsIdempotent: allIdempotent,
	allContentPayloadsPreserved: allPayloadsPreserved,
	allMarkdownOutputsFreeOfStateJunk: allClean,
	originalCanvasesUnchanged: originalsUnchanged,
});
console.log(`Report: ${reportPath}`);
if (!allValid || !allIdempotent || !allPayloadsPreserved || !allClean || !originalsUnchanged) {
	process.exitCode = 1;
}
