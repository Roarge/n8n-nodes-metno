// Unit tests for criteria 7 to 9 of ROA-11 (R-REL-01, R-REL-02, R-REL-03). See README.md in this
// directory for what they rely on.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadWeatherNode, readPackageJson, repoFile } from './package-loader.mts';

// The source files of node and credential code: every file under nodes/ and credentials/.
function codeFiles(): string[] {
	const files: string[] = [];
	const walk = (dir: string): void => {
		for (const entry of readdirSync(repoFile(dir))) {
			const path = `${dir}/${entry}`;
			if (statSync(repoFile(path)).isDirectory()) {
				walk(path);
			} else if (/\.(ts|mts|cts|js|mjs|cjs)$/.test(entry)) {
				files.push(path);
			}
		}
	};
	walk('nodes');
	walk('credentials');
	return files;
}

// The node and credential code, which must include the MET Norway Weather node.
async function nodeAndCredentialCode(): Promise<Array<{ file: string; text: string }>> {
	const node = await loadWeatherNode();
	const files = codeFiles();
	expect(files, 'node and credential code').toContain(node.file);
	return files.map((file) => ({ file, text: readFileSync(repoFile(file), 'utf8') }));
}

function findings(code: Array<{ file: string; text: string }>, patterns: RegExp[]): string[] {
	const found: string[] = [];
	for (const { file, text } of code) {
		for (const pattern of patterns) {
			const match = pattern.exec(text);
			if (match !== null) {
				found.push(`${file}: ${match[0]}`);
			}
		}
	}
	return found;
}

describe('ROA-11 criterion 7: lint passes in strict mode', () => {
	it('package.json lists the MET Norway Weather node and sets n8n.strict to true', async () => {
		await loadWeatherNode();
		const n8n = readPackageJson().n8n as Record<string, unknown>;
		expect(n8n.strict, 'n8n.strict in package.json').toBe(true);
	});

	it('eslint.config.mjs is the default configuration of the n8n node CLI', () => {
		const template = readFileSync(
			repoFile('node_modules/@n8n/node-cli/dist/template/templates/shared/default/eslint.config.mjs'),
			'utf8',
		);
		const current = readFileSync(repoFile('eslint.config.mjs'), 'utf8');
		const normalise = (text: string): string => text.replace(/\s+/g, ' ').trim();
		expect(normalise(current)).toBe(normalise(template));
	});

	it('node and credential code turns off no lint rule', async () => {
		const code = await nodeAndCredentialCode();
		expect(findings(code, [/eslint-disable/, /eslint\s+[a-z@/-]+\s*:\s*(?:0|off)\b/i])).toEqual([]);
	});

	it('npm run lint passes', { timeout: 300_000 }, () => {
		// Lint runs as it does from a shell: without the variables the test runner sets, since
		// NODE_ENV=test changes which rules the n8n linter applies.
		const env = Object.fromEntries(
			Object.entries(process.env).filter(([name]) => name !== 'NODE_ENV' && !name.startsWith('VITEST')),
		);
		const result = spawnSync('npm', ['run', 'lint'], {
			cwd: repoFile('.'),
			encoding: 'utf8',
			env,
			timeout: 280_000,
		});
		expect(result.status, `npm run lint failed:\n${result.stdout}\n${result.stderr}`).toBe(0);
	});
});

describe('ROA-11 criterion 8: no run-time dependencies', () => {
	it('package.json has no dependencies entries', () => {
		expect(readPackageJson().dependencies ?? {}).toEqual({});
	});
});

describe('ROA-11 criterion 9: no environment variables or files', () => {
	it('node and credential code reads no environment variable', async () => {
		const code = await nodeAndCredentialCode();
		const patterns = [
			/\bprocess\s*(?:\?\.|\.)\s*env\b/,
			/\bprocess\s*(?:\?\.)?\s*\[\s*['"`]env['"`]\s*\]/,
			/\bimport\.meta\.env\b/,
			/['"`](?:node:)?process['"`]/,
		];
		expect(findings(code, patterns)).toEqual([]);
	});

	it('node and credential code reads and writes no file', async () => {
		const code = await nodeAndCredentialCode();
		const patterns = [
			/['"`](?:node:)?fs(?:\/promises)?['"`]/,
			/['"`](?:fs-extra|graceful-fs)['"`]/,
			/\.\s*(?:createReadStream|createWriteStream|writeContentToFile|getStoragePath|resolvePath)\s*\(/,
			/\b(?:readFile|readFileSync|writeFile|writeFileSync|appendFile|appendFileSync|openSync|readdirSync|mkdirSync|unlinkSync|rmSync)\s*\(/,
		];
		expect(findings(code, patterns)).toEqual([]);
	});
});
