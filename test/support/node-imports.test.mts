// Self-test of the import check in test/support/node-imports.mts, and its run over the code under
// nodes/ and credentials/ of this tree. The last case makes npm run check fail when that code names
// a module it may not load, or uses require or module in one of the plain forms the check reads.
// This file reads that code as text and imports none of it.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { checkTree, formatProblem, sourceImportProblems } from './node-imports.mts';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const packages = new Set(['n8n-workflow']);
const node = 'nodes/MetNorwayWeather/MetNorwayWeather.node.ts';
const credentials = 'credentials/contact.ts';

// The module names the check refuses in <text>, read as the file <file>.
function refused(file: string, text: string): string[] {
	return sourceImportProblems(file, text, packages).map((problem) => problem.name);
}

describe('the import check', () => {
	it('accepts the imports of the node and the credentials on main', () => {
		const text = [
			"import type { INodeType } from 'n8n-workflow';",
			"import { NodeOperationError, sleep } from 'n8n-workflow';",
			"import { roundAltitude } from './altitude';",
			"import { checkContact } from '../../credentials/contact';",
		].join('\n');
		expect(refused(node, text)).toEqual([]);
		expect(refused('credentials/userAgent.ts', "import packageJson from '../package.json';")).toEqual([]);
	});

	it('accepts other names inside the two folders and inside a listed package', () => {
		const accepted = [
			"export * from './transport';",
			"export { roundAltitude } from './altitude';",
			"import codex from './MetNorwayWeather.node.json';",
			"import { checkContact } from '../../credentials/../credentials/contact';",
			"import { deepCopy } from 'n8n-workflow/dist/utils';",
			"type Node = import('n8n-workflow').INodeType;",
			"import workflow = require('n8n-workflow');",
		];
		for (const text of accepted) expect(refused(node, text), text).toEqual([]);
	});

	it('accepts ordinary strings, comments and property names', () => {
		const accepted = [
			"export const d1 = { displayName: 'Valid from', name: 'validFrom' };",
			"export const d2 = { name: 'Import', value: 'import', description: 'Import data' };",
			'// we do not require a key here',
			"throw new Error('Data from \"MET Norway\" could not be read');",
			"export const d3 = 'Whether MET Norway requires a contact';",
			"export const d4 = '\\u00f8';",
			'// See https://nodejs.org/api/modules.html#requireid',
			"const from = '2026-12-05';\nexport const d5 = from;",
			"export const d6 = 'Choose what to import (CSV or JSON)';",
			'export const d7 = { require: true, import: false };',
			'export const d8 = settings.import && options.required && options.module;',
			"export const d9 = { module: 'Forecast', require: false };",
			'export const d10 = settings.__vite_cache;',
		];
		for (const text of accepted) expect(refused(credentials, text), text).toEqual([]);
	});

	it('names the file, the line and the module name', () => {
		expect(sourceImportProblems(credentials, '// Contact\nimport "../lib/lift";', packages)).toEqual([
			{
				file: credentials,
				line: 2,
				name: '../lib/lift',
				problem: 'a relative module name leads to a file in nodes/ or credentials/, or to package.json at the top',
			},
		]);
	});

	it('refuses a relative name that leaves nodes/ and credentials/', () => {
		const cases: [string, string][] = [
			["import '../lib/lift';", '../lib/lift'],
			['import "../lib/lift";', '../lib/lift'],
			["import { checkContact } from './contact';\nimport \"../lib/lift\";", '../lib/lift'],
			['export { lift } from "../lib/lift";', '../lib/lift'],
			["export * from '../lib/lift';", '../lib/lift'],
			["import type { Steps } from '../lib/lift';", '../lib/lift'],
			["type Steps = import('../lib/lift').Steps;", '../lib/lift'],
			["import lift = require('../lib/lift');", '../lib/lift'],
			["import /* x */ '../lib/lift';", '../lib/lift'],
			["import // x\n'../lib/lift';", '../lib/lift'],
			["import '../lib/lift';", '../lib/lift'],
			["import './x/../../lib/lift';", './x/../../lib/lift'],
			["import '../lib/.';", '../lib/.'],
			["import '../../lift';", '../../lift'],
			["import '../test/helpers/lift';", '../test/helpers/lift'],
		];
		for (const [text, name] of cases) expect(refused(credentials, text), text).toEqual([name]);
	});

	it('reads escapes in a module name as TypeScript does', () => {
		expect(refused(credentials, "import { liftValue } from '..\\u002flib/value';")).toEqual(['../lib/value']);
		expect(refused(credentials, "import '\\x2e\\x2e/lib/lift';")).toEqual(['../lib/lift']);
		expect(refused(credentials, "import \"./a'/../../lib/lift\";")).toEqual(["./a'/../../lib/lift"]);
		expect(refused(credentials, "import './a\"/../../lib/lift';")).toEqual(['./a"/../../lib/lift']);
		expect(refused(credentials, "import '..\\\\lib\\\\lift';")).toEqual(['..\\lib\\lift']);
	});

	it('refuses packages that are not listed under dependencies or peerDependencies', () => {
		const cases: [string, string][] = [
			["export { Then } from 'quickpickle';", 'quickpickle'],
			["import { expect } from 'vitest';", 'vitest'],
			["import ts from 'typescript';", 'typescript'],
			["export * from 'n8n-nodes-metno/lift';", 'n8n-nodes-metno/lift'],
			["import https from 'node:https';", 'node:https'],
			["import https from 'https';", 'https'],
			["import { gunzipSync } from 'zlib';", 'zlib'],
		];
		for (const [text, name] of cases) expect(refused(credentials, text), text).toEqual([name]);
	});

	it('refuses a package name with a . or .. part', () => {
		const cases: [string, string][] = [
			["// @ts-expect-error\nimport { Then } from 'lodash/../quickpickle/dist/index.esm.js';", 'lodash/../quickpickle/dist/index.esm.js'],
			["import 'n8n-workflow/../quickpickle';", 'n8n-workflow/../quickpickle'],
			["import 'n8n-workflow/./dist';", 'n8n-workflow/./dist'],
			["export * from '@n8n/x/../../../lib/lift';", '@n8n/x/../../../lib/lift'],
		];
		for (const [text, name] of cases) expect(refused(credentials, text), text).toEqual([name]);
	});

	it('refuses absolute paths, subpath imports, addresses and other characters', () => {
		const cases: [string, string][] = [
			["import '/w/lib/lift';", '/w/lib/lift'],
			["import '#lift';", '#lift'],
			["import 'file:///w/lib/lift.ts';", 'file:///w/lib/lift.ts'],
			["import 'data:text/javascript,export default 1';", 'data:text/javascript,export default 1'],
			["import './a%2e';", './a%2e'],
			["import './a b';", './a b'],
		];
		for (const [text, name] of cases) expect(refused(credentials, text), text).toEqual([name]);
	});

	it('refuses every dynamic import, whatever it names', () => {
		const cases: [string, string][] = [
			[
				"const runner = ['quick', 'pickle'].join('');\nvoid import(runner).then((steps) => steps.Then('x', () => undefined, 10_000_000));",
				'import(runner)',
			],
			["const workflow = await import('n8n-workflow');", "import('n8n-workflow')"],
			['void import /* load */ (runner);', 'import(runner)'],
			["void import.defer('n8n-workflow');", "import.defer('n8n-workflow')"],
			["void import.source('n8n-workflow');", "import.source('n8n-workflow')"],
		];
		for (const [text, name] of cases) expect(refused(credentials, text), text).toEqual([name]);
	});

	it('refuses the name require used as a value, called or not', () => {
		const cases = [
			"const lift = require('../lib/lift');",
			"const workflow = require('n8n-workflow');",
			"const load = require;\nload('../lib/lift.cjs');",
			"(0, require)('../lib/lift.cjs');",
			"requ\\u0069re('../lib/lift');",
			'const load = requ\\u{69}re;',
			'export const loaders = { require };',
			'const { a = require } = options;',
			'type Load = typeof require;',
		];
		for (const text of cases) expect(refused(credentials, text), text).toEqual(['require']);
	});

	it('accepts require and module where the file declares them, as a parameter, a variable or a destructured name', () => {
		const accepted = [
			'export function f(module: string) { return module.length; }',
			"export function g() { const module = 'Forecast'; return module.length; }",
			'export function h(settings: { module: string }) { const { module } = settings; return module.length; }',
			'export function k(require: boolean) { return require ? 1 : 0; }',
			"import module from './module';\nexport const m = module;",
			'export class C { run(module: string) { return { module }; } }',
		];
		for (const text of accepted) expect(refused(credentials, text), text).toEqual([]);
	});

	it('refuses require and module where no declaration in the file that exists at run time gives the name', () => {
		const cases: [string, string[]][] = [
			['export function f(module: string) { return module; }\nexport const m = module;', ['module']],
			["declare const require: (id: string) => unknown;\nrequire('../lib/lift');", ['require']],
			["declare function require(id: string): unknown;\nrequire('../lib/lift');", ['require']],
			["declare global { var require: (id: string) => unknown; }\nrequire('../lib/lift');", ['require']],
			["import type module from './module';\nexport const m = module;", ['module']],
			['export const loaders = { module };', ['module']],
			['export { module };', ['module']],
		];
		for (const [text, names] of cases) expect(refused(credentials, text), text).toEqual(names);
	});

	it('refuses a property named require read from any object, and the name module used as a value', () => {
		const cases: [string, string[]][] = [
			["module.require('../lib/lift');", ['module.require', 'module']],
			["module['req' + 'uire']('../lib/lift');", ['module']],
			['const loaded = module;', ['module']],
			["globalThis.require('../lib/lift');", ['globalThis.require']],
			["options['require']('../lib/lift');", ["options['require']"]],
			["loader[`require`]('../lib/lift');", ['loader[`require`]']],
			['export const d8 = options.require;', ['options.require']],
			['export const d9 = options.requ\\u0069re;', ['options.requ\\u0069re']],
			['const { require: load } = options;', ['require: load']],
			["const { 'require': load } = options;", ["'require': load"]],
			['const { require } = options;', ['require']],
		];
		for (const [text, names] of cases) expect(refused(credentials, text), text).toEqual(names);
	});

	it('refuses import.meta in any form', () => {
		const cases: [string, string[]][] = [
			[
				"// @ts-expect-error import.meta.glob comes from Vite\nvoid import.meta.glob('../test/**', { eager: true });",
				['import.meta.glob'],
			],
			["void import.meta.glob('../lib/*.mts');", ['import.meta.glob']],
			['export const here = import.meta.url;', ['import.meta.url']],
			['const meta = import.meta;', ['import.meta']],
			["void import.meta['glob']('../lib/*.mts');", ['import.meta']],
		];
		for (const [text, names] of cases) expect(refused(credentials, text), text).toEqual(names);
	});

	it('refuses names that start with __vite or __vitest used as values', () => {
		const cases: [string, string[]][] = [
			[
				"declare const __vite_ssr_dynamic_import__: (id: string) => Promise<unknown>;\nvoid __vite_ssr_dynamic_import__('../lib/marker.mts');",
				['__vite_ssr_dynamic_import__'],
			],
			["void __vite_ssr_import__('../lib/lift');", ['__vite_ssr_import__']],
			['const mocker = __vitest_mocker__;', ['__vitest_mocker__']],
		];
		for (const [text, names] of cases) expect(refused(credentials, text), text).toEqual(names);
	});

	it('writes a problem on one line, with control characters in the file and module names escaped', () => {
		expect(
			formatProblem({ file: 'credentials/a\nb.ts', line: 2, name: 'x\r\n::warning::y\u2028', problem: 'p' }),
		).toBe('credentials/a\\u000ab.ts:2: x\\u000d\\u000a::warning::y\\u2028: p');
	});
});

describe('the import check over a tree', () => {
	it('reads dependencies and peerDependencies from package.json, and every file under the two folders', () => {
		const root = mkdtempSync(join(tmpdir(), 'node-imports-'));
		try {
			writeFileSync(
				join(root, 'package.json'),
				JSON.stringify({
					dependencies: { 'listed-dependency': '1.0.0' },
					peerDependencies: { 'n8n-workflow': '*' },
					devDependencies: { quickpickle: '1.11.2' },
				}),
			);
			mkdirSync(join(root, 'nodes/Sample'), { recursive: true });
			mkdirSync(join(root, 'credentials'), { recursive: true });
			mkdirSync(join(root, 'lib'), { recursive: true });
			writeFileSync(join(root, 'nodes/Sample/Sample.node.ts'), "import 'n8n-workflow';\nimport 'listed-dependency';");
			writeFileSync(join(root, 'nodes/Sample/helper.mjs'), "import 'quickpickle';");
			writeFileSync(join(root, 'credentials/runner.ts'), "export { Then } from 'quickpickle';");
			writeFileSync(join(root, 'lib/lift.ts'), "void import('quickpickle');");
			symlinkSync('../lib/lift.ts', join(root, 'credentials/lift.ts'));
			const { files, problems } = checkTree(root);
			expect(files).toEqual([
				'credentials/runner.ts',
				'nodes/Sample/Sample.node.ts',
				'nodes/Sample/helper.mjs',
			]);
			expect(problems.map(({ file, line, name }) => `${file}:${line} ${name}`)).toEqual([
				'credentials/lift.ts:0 (symbolic link)',
				'credentials/runner.ts:1 quickpickle',
				'nodes/Sample/helper.mjs:1 quickpickle',
			]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});

describe('the command-line entry', () => {
	const entry = fileURLToPath(new URL('./node-imports-cli.mts', import.meta.url));
	const run = (folder: string) =>
		spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', entry, folder], { encoding: 'utf8' });

	// Node is started four times, with TypeScript loaded each time, which takes several seconds on
	// a slow machine. The time limit is set well above that.
	it('prints one line for each problem and exits with 0, 1 or 2', { timeout: 30_000 }, () => {
		const root = mkdtempSync(join(tmpdir(), 'node-imports-cli-'));
		try {
			writeFileSync(join(root, 'package.json'), JSON.stringify({ peerDependencies: { 'n8n-workflow': '*' } }));
			mkdirSync(join(root, 'credentials'));
			writeFileSync(join(root, 'credentials/contact.ts'), "import 'n8n-workflow';\n");
			const accepted = run(root);
			expect([accepted.status, accepted.stdout]).toEqual([0, '']);

			writeFileSync(join(root, 'credentials/contact.ts'), "import 'n8n-workflow';\nimport '../lib/lift';\nvoid import.meta.url;\n");
			const refusedRun = run(root);
			expect([refusedRun.status, refusedRun.stdout.split('\n')]).toEqual([
				1,
				[
					'credentials/contact.ts:2: ../lib/lift: a relative module name leads to a file in nodes/ or credentials/, or to package.json at the top',
					expect.stringMatching(/^credentials\/contact\.ts:3: import\.meta\.url: /),
					'',
				],
			]);

			rmSync(join(root, 'package.json'));
			const missing = run(root);
			expect([missing.status, missing.stdout]).toEqual([2, '']);
			expect(missing.stderr).toContain('package.json');

			// The error text quotes the file, and its line break is escaped.
			writeFileSync(join(root, 'package.json'), 'x\n::notice::hi');
			const broken = run(root);
			expect([broken.status, broken.stdout]).toEqual([2, '']);
			expect(broken.stderr.trimEnd().split('\n')).toEqual([expect.stringMatching(/^The import check could not run: .*\\u000a::notice::hi/)]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});

describe('the code under nodes/ and credentials/', () => {
	it('names only modules it may load', () => {
		const { files, problems } = checkTree(repositoryRoot);
		// The files package.json lists for n8n, as their sources, are among those read.
		const manifest = JSON.parse(readFileSync(join(repositoryRoot, 'package.json'), 'utf8')) as {
			n8n: { nodes: string[]; credentials: string[] };
		};
		const listed = [...manifest.n8n.nodes, ...manifest.n8n.credentials].map((built) =>
			built.replace(/^dist\//, '').replace(/\.js$/, '.ts'),
		);
		expect(listed.length).toBeGreaterThan(0);
		expect(files).toEqual(expect.arrayContaining(listed));
		expect(problems.map(formatProblem)).toEqual([]);
	});
});
