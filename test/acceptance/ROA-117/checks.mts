// Shared reading and checks for the tests of ROA-117. It is not a test file. See README.md in this
// directory.
//
// "The built package" is what npm run build leaves under dist/. To keep two test files that build
// at the same time from removing each other's dist/, every build runs in a fresh copy of the
// repository in a temporary directory, with node_modules linked to the one of the repository.
// Lint runs in the repository itself, as npm run check runs it.

import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

/** Real time a build or a lint run may take. */
export const longRunMs = 300_000;

export const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));

export interface Built {
	/** The temporary copy of the repository that was built. */
	root: string;
	/** Its dist directory. */
	dist: string;
}

export interface Listed {
	kind: 'node' | 'credential';
	/** The entry of the n8n section of package.json, such as dist/nodes/A/A.node.js. */
	entry: string;
	/** The absolute path of the built file. */
	file: string;
}

export interface Named {
	entry: string;
	name: unknown;
	displayName: unknown;
}

export interface IconFiles {
	entry: string;
	light: string;
	dark: string;
}

interface RunResult {
	status: number | null;
	signal: NodeJS.Signals | null;
	output: string;
}

const temporaryRoots: string[] = [];
let building: Promise<Built> | undefined;

/** The environment of a child process, without what vitest sets. NODE_ENV=test changes n8n's rules. */
function childEnvironment(): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...process.env };
	for (const key of Object.keys(env)) {
		if (key === 'NODE_ENV' || key.startsWith('VITEST')) {
			delete env[key];
		}
	}
	return env;
}

function run(command: string, args: string[], cwd: string): Promise<RunResult> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, { cwd, env: childEnvironment(), stdio: ['ignore', 'pipe', 'pipe'] });
		const chunks: Buffer[] = [];
		child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
		child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
		child.on('error', reject);
		child.on('close', (status, signal) => {
			resolve({ status, signal, output: Buffer.concat(chunks).toString('utf8') });
		});
	});
}

function withoutColour(text: string): string {
	// eslint's and n8n-node's output carries ANSI colour codes, which start with the escape character.
	return text.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g'), '');
}

async function buildCopy(): Promise<Built> {
	const root = mkdtempSync(join(tmpdir(), 'roa-117-'));
	temporaryRoots.push(root);
	const skipped = new Set(['.git', 'node_modules', 'dist']);
	cpSync(repositoryRoot, root, {
		recursive: true,
		filter: (source) => {
			const path = relative(repositoryRoot, source);
			return path === '' || !skipped.has(path.split(sep)[0] as string);
		},
	});
	symlinkSync(join(repositoryRoot, 'node_modules'), join(root, 'node_modules'), 'dir');
	const result = await run('npm', ['run', 'build'], root);
	expect(result.status, `npm run build failed:\n${withoutColour(result.output)}`).toBe(0);
	return { root, dist: join(root, 'dist') };
}

/** Runs npm run build once for the test file and gives the built package. */
export function builtPackage(): Promise<Built> {
	building ??= buildCopy();
	return building;
}

/** Removes the temporary copies this test file made. */
export function removeBuilds(): void {
	for (const root of temporaryRoots.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
	building = undefined;
}

function readPackageJson(root: string): Record<string, unknown> {
	return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
}

/** The name field of package.json at the top of the repository. */
export function packageName(): unknown {
	return readPackageJson(repositoryRoot).name;
}

/** Every node and credential the n8n section of package.json of the built copy lists. */
export function listedFiles(built: Built): Listed[] {
	const section = readPackageJson(built.root).n8n as Record<string, unknown> | undefined;
	expect(section !== null && typeof section === 'object', 'package.json has an n8n section').toBe(true);
	const listed: Listed[] = [];
	for (const [kind, key, ending] of [
		['node', 'nodes', '.node.js'],
		['credential', 'credentials', '.credentials.js'],
	] as const) {
		const entries = (section as Record<string, unknown>)[key];
		expect(Array.isArray(entries) && entries.length > 0, `package.json lists ${key} in n8n.${key}`).toBe(true);
		for (const entry of entries as unknown[]) {
			expect(typeof entry === 'string' && entry.startsWith('dist/') && entry.endsWith(ending), `n8n.${key} entry ${String(entry)}`).toBe(true);
			listed.push({ kind, entry: entry as string, file: join(built.root, entry as string) });
		}
	}
	return listed;
}

/** The codex file n8n reads for a node: the built node file with .node.json in place of .node.js. */
export function codexFileOf(node: Listed): string {
	return `${node.file.slice(0, -'.js'.length)}.json`;
}

/**
 * Loads a built file as n8n does: required as CommonJS, and the class named as the file without
 * .node.js or .credentials.js is created without arguments.
 */
export function loadBuilt(listed: Listed): Record<string, unknown> {
	expect(existsSync(listed.file), `${listed.entry} exists in the built package`).toBe(true);
	const require = createRequire(import.meta.url);
	const className = basename(listed.file).replace(listed.kind === 'node' ? /\.node\.js$/ : /\.credentials\.js$/, '');
	const loaded = require(listed.file) as Record<string, unknown>;
	const Type = loaded[className];
	expect(typeof Type, `${listed.entry} exports a class ${className}`).toBe('function');
	return new (Type as new () => Record<string, unknown>)();
}

/** The icon a listed node (description.icon) or credential (icon) gives. */
export function iconOf(listed: Listed): unknown {
	const instance = loadBuilt(listed);
	if (listed.kind === 'node') {
		const description = instance.description as Record<string, unknown> | undefined;
		expect(description !== null && typeof description === 'object', `${listed.entry} has a description`).toBe(true);
		return (description as Record<string, unknown>).icon;
	}
	return instance.icon;
}

/** The name and display name of a listed node (in its description) or credential. */
export function namesOf(listed: Listed): Named {
	const instance = loadBuilt(listed);
	const holder = (listed.kind === 'node' ? instance.description : instance) as Record<string, unknown> | undefined;
	expect(holder !== null && typeof holder === 'object', `${listed.entry} has a description`).toBe(true);
	return { entry: listed.entry, name: (holder as Record<string, unknown>).name, displayName: (holder as Record<string, unknown>).displayName };
}

/** Checks that an icon names a light and a dark variant, each a file: reference. */
export function expectLightAndDark(listed: Listed, icon: unknown): { light: string; dark: string } {
	const variants = icon as Record<string, unknown> | undefined;
	expect(variants !== null && typeof variants === 'object' && !Array.isArray(variants), `${listed.entry} names its icon as { light, dark }, not ${JSON.stringify(icon)}`).toBe(true);
	const { light, dark } = variants as Record<string, unknown>;
	for (const [variant, value] of [['light', light], ['dark', dark]] as const) {
		expect(typeof value === 'string' && value.startsWith('file:'), `${listed.entry} names a ${variant} icon file, not ${JSON.stringify(value)}`).toBe(true);
	}
	return { light: light as string, dark: dark as string };
}

/**
 * Resolves a file: reference as n8n does, from the directory of the built file, and checks that it
 * ends in the given ending and is a file inside the built package.
 */
export function expectIconFile(built: Built, listed: Listed, reference: string, ending: string): string {
	const file = join(dirname(listed.file), reference.slice('file:'.length));
	expect(file.endsWith(ending), `${listed.entry}: ${reference} ends in ${ending}`).toBe(true);
	const inside = relative(built.dist, file);
	expect(inside !== '' && !inside.startsWith('..') && !isAbsolute(inside), `${listed.entry}: ${reference} lies inside dist/`).toBe(true);
	expect(existsSync(file) && statSync(file).isFile(), `${listed.entry}: ${reference} exists in the built package as dist/${inside}`).toBe(true);
	return file;
}

/** Checks that the light and the dark file are different files, by path and by content. */
export function expectDifferentFiles(icon: IconFiles): void {
	expect(icon.light, `${icon.entry}: the light and the dark variant are different paths`).not.toBe(icon.dark);
	expect(readFileSync(icon.light).equals(readFileSync(icon.dark)), `${icon.entry}: the light and the dark variant have different content`).toBe(false);
}

function rootStartTag(svg: string): { name: string; attributes: Map<string, string> } {
	let text = svg.replace(/^\uFEFF/, '');
	for (;;) {
		const trimmed = text.replace(/^\s+/, '');
		const prolog = /^(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>)/i.exec(trimmed);
		if (prolog === null) {
			text = trimmed;
			break;
		}
		text = trimmed.slice(prolog[0].length);
	}
	const tag = /^<([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*\/?>/.exec(text);
	expect(tag, 'the file starts with a root element').not.toBeNull();
	const attributes = new Map<string, string>();
	for (const match of ((tag as RegExpExecArray)[2] as string).matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
		attributes.set(match[1] as string, (match[2] ?? match[3]) as string);
	}
	return { name: (tag as RegExpExecArray)[1] as string, attributes };
}

function length(text: string | undefined): { value: number; unit: string } | undefined {
	const match = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([A-Za-z%]*)\s*$/.exec(text ?? '');
	return match === null ? undefined : { value: Number(match[1]), unit: match[2] as string };
}

/**
 * Checks that the root element of an SVG file is square: its viewBox has equal width and height,
 * or, without a viewBox, its width and height attributes are equal.
 */
export function expectSquareSvg(file: string): void {
	const { name, attributes } = rootStartTag(readFileSync(file, 'utf8'));
	expect(name, `${file}: the root element`).toBe('svg');
	const viewBox = attributes.get('viewBox');
	if (viewBox !== undefined) {
		const numbers = viewBox.trim().split(/[\s,]+/).map(Number);
		expect(numbers.length === 4 && numbers.every(Number.isFinite), `${file}: viewBox ${viewBox} has four numbers`).toBe(true);
		expect(numbers[2], `${file}: viewBox ${viewBox} has equal width and height`).toBe(numbers[3]);
		return;
	}
	const width = length(attributes.get('width'));
	const height = length(attributes.get('height'));
	expect(width, `${file}: without a viewBox, the root element has a width`).toBeDefined();
	expect(height, `${file}: without a viewBox, the root element has a height`).toBeDefined();
	expect(width, `${file}: without a viewBox, width and height are equal`).toEqual(height);
}

/** The light and the dark icon file of every listed node and credential. */
export function iconFiles(built: Built): IconFiles[] {
	return listedFiles(built).map((listed) => {
		const { light, dark } = expectLightAndDark(listed, iconOf(listed));
		return {
			entry: listed.entry,
			light: expectIconFile(built, listed, light, '.svg'),
			dark: expectIconFile(built, listed, dark, '.svg'),
		};
	});
}

/** Runs npm run lint in the repository, as npm run check runs it, and gives its output without colour. */
export async function runLint(): Promise<string> {
	const result = await run('npm', ['run', 'lint'], repositoryRoot);
	const output = withoutColour(result.output);
	// eslint ends with 0 without errors and 1 with errors. Anything else means lint did not run through.
	expect(result.signal, `npm run lint was stopped:\n${output}`).toBeNull();
	expect([0, 1], `npm run lint ran through:\n${output}`).toContain(result.status);
	return output;
}

/** Checks that lint output reports no problem of the given rule. */
export function expectNoWarningOf(output: string, rule: string): void {
	const lines = output.split('\n').filter((line) => line.includes(rule));
	expect(lines, `lint reports ${rule}`).toEqual([]);
}

/** The words of a name: split at anything but letters and digits, and at camel case. */
export function wordsOf(text: string): string[] {
	return text
		.split(/[^A-Za-z0-9]+/)
		.flatMap((part) => part.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(' '))
		.filter((word) => word !== '');
}

/** Checks that none of the texts contains the word, in any letter case. */
export function expectNoWord(texts: Array<{ what: string; text: unknown }>, word: string): void {
	expect(texts.length, 'names read').toBeGreaterThan(0);
	for (const { what, text } of texts) {
		expect(typeof text, `${what} is a text`).toBe('string');
		const found = wordsOf(text as string).filter((candidate) => candidate.toLowerCase() === word.toLowerCase());
		expect(found, `${what} ${JSON.stringify(text)} contains the word ${word}`).toEqual([]);
	}
}

/** The package name, and the name and display name of every listed node and credential. */
export function namesToCheck(built: Built): Array<{ what: string; text: unknown }> {
	const texts: Array<{ what: string; text: unknown }> = [{ what: 'the package name', text: packageName() }];
	for (const listed of listedFiles(built)) {
		const named = namesOf(listed);
		texts.push({ what: `the name of ${named.entry}`, text: named.name });
		texts.push({ what: `the display name of ${named.entry}`, text: named.displayName });
	}
	return texts;
}

/** Checks the codex file of every listed node: it exists and its categories are exactly the given ones. */
export function expectCodexFiles(built: Built, categories: string[]): void {
	const nodes = listedFiles(built).filter((listed) => listed.kind === 'node');
	for (const node of nodes) {
		expectCodexFile(node, categories);
	}
}

export function expectCodexExists(node: Listed): string {
	const file = codexFileOf(node);
	expect(existsSync(file) && statSync(file).isFile(), `the codex file of ${node.entry} exists`).toBe(true);
	return file;
}

export function expectCategories(node: Listed, file: string, categories: string[]): void {
	const codex = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
	const found = codex.categories;
	expect(Array.isArray(found), `the codex file of ${node.entry} has a categories list`).toBe(true);
	expect([...(found as unknown[])].sort(), `the categories of ${node.entry}`).toEqual([...categories].sort());
}

function expectCodexFile(node: Listed, categories: string[]): void {
	expectCategories(node, expectCodexExists(node), categories);
}
