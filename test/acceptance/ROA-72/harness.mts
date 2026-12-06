// Test support for the ROA-72 acceptance tests. It is not a test file. See README.md in this directory.
//
// The node is found as in ROA-11 and run with a fake execution context. Each workflow node keeps its
// workflow static data as JSON text between runs, as n8n saves it. A request the node sends waits
// until the test answers it, or is answered at once by an answer given before the run. The store is
// read with storedEntries from nodes/MetNorwayWeather/store.ts. The clock, when set, is vitest's fake
// Date. Nothing here reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const storeModule = 'nodes/MetNorwayWeather/store.ts';

/** The normalised URL of Text Forecast Land Overview, under which the store keeps its entry. */
export const landOverviewUrl = 'https://api.met.no/weatherapi/textforecast/3.0/landoverview.json';

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

// Values as the scenario gives them, keyed by display name. Option values are option names.
export type Settings = Record<string, string>;

// The order in which parameters are set.
const settingOrder = ['Resource', 'Operation', 'Forecast Type', 'Language', 'Geographic Domain', 'Output'];

export interface WorkflowNode {
	name: string;
	settings: Settings;
	// The node's workflow static data as JSON text, as it was saved after the last run.
	staticData: string;
}

interface Pending {
	resolve: (response: unknown) => void;
	reject: (failure: unknown) => void;
}

/** One execution of one node. */
export interface Run {
	node: WorkflowNode;
	// The options of each request sent in this run, in order.
	requests: Array<Record<string, unknown>>;
	pending?: Pending;
	// The answer given to every request of this run as soon as it is sent, if any.
	preset?: Answer;
	settled: boolean;
	output?: unknown;
	failure?: unknown;
	saveFailure?: unknown;
	done: Promise<void>;
	waiters: Array<() => void>;
}

/** The workflow, its nodes, the clock and the runs of one scenario or test. */
export interface Session {
	nodes: Map<string, WorkflowNode>;
	clock?: string;
	fakeClock: boolean;
	runs: Run[];
	// The answer given to every request of the next run, as described before the run.
	preset?: Answer;
}

export function newSession(): Session {
	return { nodes: new Map(), fakeClock: false, runs: [] };
}

export function addNode(session: Session, name: string, settings: Settings): WorkflowNode {
	const node: WorkflowNode = { name, settings: { ...settings }, staticData: '{}' };
	session.nodes.set(name, node);
	return node;
}

export function nodeNamed(session: Session, name: string): WorkflowNode {
	const node = session.nodes.get(name);
	expect(node, `the workflow has a node named ${name}`).toBeDefined();
	return node as WorkflowNode;
}

// The clock

export function setClock(session: Session, at: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date'] });
	}
	session.fakeClock = true;
	session.clock = at;
	vi.setSystemTime(new Date(at));
}

/** Ends every run still waiting, as if the network failed, and gives the real clock back. */
export async function closeSession(session: Session): Promise<void> {
	for (const run of session.runs) {
		if (run.pending !== undefined) {
			const pending = run.pending;
			run.pending = undefined;
			pending.reject(new Error('The test ended before MET answered'));
		}
		await run.done;
	}
	if (session.fakeClock) {
		vi.useRealTimers();
		session.fakeClock = false;
	}
}

// Recorded responses and answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

// A path under test/fixtures/ for a path given as test/fixtures/<dir>/<file> or as a bare file name.
export function fixturePath(given: string): string {
	if (given.startsWith('test/fixtures/')) {
		return given;
	}
	for (const dir of readdirSync(repoFile('test/fixtures'), { withFileTypes: true })) {
		if (dir.isDirectory() && existsSync(repoFile(`test/fixtures/${dir.name}/${given}`))) {
			return `test/fixtures/${dir.name}/${given}`;
		}
	}
	throw new Error(`No recorded file named ${given} under test/fixtures/`);
}

export function fixtureMeta(metaFile: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(fixturePath(metaFile)), 'utf8')) as FixtureMeta;
}

export function fixtureBytes(file: string): Buffer {
	return readFileSync(repoFile(fixturePath(file)));
}

export function parsedFixture(file: string): unknown {
	return JSON.parse(fixtureBytes(file).toString('utf8')) as unknown;
}

/**
 * MET answers with a recorded file: the status and headers of its .meta.json, the body
 * gzip-compressed as its content-encoding says, and content-length set to the bytes sent.
 */
export function recordedAnswer(file: string): Answer {
	const meta = fixtureMeta(file.replace(/\.json$/, '.meta.json'));
	const headers = { ...meta.response.headers };
	const plain = fixtureBytes(file);
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** The recorded 304: the status and headers of the .meta.json unchanged, and no bytes of body. */
export function recordedEmptyAnswer(metaFile: string): Answer {
	const meta = fixtureMeta(metaFile);
	return { statusCode: meta.response.status, headers: { ...meta.response.headers }, body: Buffer.alloc(0) };
}

/** A described 200 with an empty body: only content-type and content-encoding. */
export function emptyEncodedAnswer(contentType: string, encoding: string): Answer {
	return {
		statusCode: 200,
		headers: { 'content-type': contentType, 'content-encoding': encoding },
		body: Buffer.alloc(0),
	};
}

// Parameters of the node

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of the node, keyed by parameter name, as n8n holds them.
class NodeParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	has(name: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.values, name);
	}

	value(name: string, depth = 0): unknown {
		if (this.has(name)) {
			return this.values[name];
		}
		const shown = this.properties.find((property) => property.name === name && this.isShown(property, depth));
		return shown === undefined ? undefined : structuredClone(shown.default);
	}

	isShown(property: NodeProperty, depth = 0): boolean {
		if (depth > 10) {
			return false;
		}
		for (const [key, allowed] of Object.entries(property.displayOptions?.show ?? {})) {
			if (!key.startsWith('@') && Array.isArray(allowed) && !allowed.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		for (const [key, hidden] of Object.entries(property.displayOptions?.hide ?? {})) {
			if (!key.startsWith('@') && Array.isArray(hidden) && hidden.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		return true;
	}

	// Sets a parameter given by display name. An option is the one with that name, else the one
	// with that value. Any other field gets the text.
	setByDisplayName(displayName: string, given: string): void {
		const shown = this.properties.filter(
			(property) => property.displayName === displayName && this.isShown(property),
		);
		expect(shown.length, `parameters named ${displayName} shown for these settings`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const options = optionsOf(property);
			const option =
				options.find((candidate) => candidate.name === given) ??
				options.find((candidate) => candidate.value === given);
			expect(option, `parameter ${displayName} offers no option ${given}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else {
			this.values[name] = given;
		}
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}

	get(path: string, fallback: unknown, hasFallback: boolean): unknown {
		const [first, ...rest] = path.split('.');
		let current: unknown = this.value(first as string);
		for (const key of rest) {
			current =
				current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined;
		}
		if (current === undefined) {
			if (hasFallback) {
				return fallback;
			}
			throw new Error(`Could not get parameter ${path}`);
		}
		return current;
	}
}

// Running the node

function wake(run: Run): void {
	const waiters = run.waiters.splice(0);
	for (const waiter of waiters) {
		waiter();
	}
}

// Resolves once the run has ended or has a request that waits for its answer.
function nextEvent(run: Run): Promise<void> {
	if (run.settled || run.pending !== undefined) {
		return Promise.resolve();
	}
	return new Promise((resolve) => {
		run.waiters.push(resolve);
	});
}

function responseOf(answer: Answer): unknown {
	return {
		statusCode: answer.statusCode,
		statusMessage: '',
		headers: { ...answer.headers },
		body: Buffer.from(answer.body),
	};
}

/**
 * Starts one run of the node, with one input item, at the time on the clock if one is set. A
 * preset answer of the session answers every request of this run at once. Returns once the run has
 * ended or has sent a request that waits for its answer.
 */
export async function startRun(session: Session, workflowNode: WorkflowNode): Promise<Run> {
	for (const earlier of session.runs) {
		expect(earlier.settled, `an earlier run of ${earlier.node.name} still waits for an answer from MET`).toBe(true);
	}
	if (session.clock !== undefined) {
		setClock(session, session.clock);
	}

	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const parameters = new NodeParameters(properties as NodeProperty[]);
	for (const displayName of settingOrder) {
		const given = workflowNode.settings[displayName];
		if (given !== undefined) {
			parameters.setByDisplayName(displayName, given);
		}
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: `roa-72-${workflowNode.name.replace(/\W+/g, '-').toLowerCase()}`,
		name: workflowNode.name,
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};

	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(workflowNode.staticData) as Record<string, unknown>,
		global: {},
	};

	const run: Run = {
		node: workflowNode,
		requests: [],
		preset: session.preset,
		settled: false,
		done: Promise.resolve(),
		waiters: [],
	};
	session.preset = undefined;

	const send = (options: unknown): Promise<unknown> => {
		// A copy, so that a later change to the options or their headers is not seen here.
		const sent = { ...((options ?? {}) as Record<string, unknown>) };
		if (sent.headers !== null && typeof sent.headers === 'object') {
			sent.headers = { ...(sent.headers as Record<string, unknown>) };
		}
		run.requests.push(sent);
		if (run.preset !== undefined) {
			return Promise.resolve(responseOf(run.preset));
		}
		return new Promise((resolve, reject) => {
			run.pending = { resolve, reject };
			wake(run);
		});
	};

	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, rest[0], rest.length > 0);
		},
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		continueOnFail: () => false,
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => 'manual',
		getTimezone: () => 'UTC',
		getExecutionCancelSignal: () => undefined,
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send(options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) => send(options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
			constructExecutionMetaData: (data: unknown[], extra: { itemData: unknown }) =>
				data.map((entry) => ({ ...(entry as object), pairedItem: extra.itemData })),
		},
	};

	session.runs.push(run);
	run.done = (async () => {
		try {
			run.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		} catch (failure) {
			run.failure = failure;
		}
		// n8n saves static data as JSON, whether or not the node failed.
		try {
			workflowNode.staticData = JSON.stringify(staticData.node ?? {});
		} catch (failure) {
			run.saveFailure = failure;
		}
		run.settled = true;
		wake(run);
	})();

	await nextEvent(run);
	return run;
}

export function lastRun(session: Session): Run {
	const run = session.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

/** Answers the request that waits, then returns once the run has ended or sent another request. */
export async function answerRequest(run: Run, answer: Answer): Promise<void> {
	expect(run.pending, `${run.node.name} has no request that waits for an answer`).toBeDefined();
	const pending = run.pending as Pending;
	run.pending = undefined;
	pending.resolve(responseOf(answer));
	await nextEvent(run);
}

/** Waits until the run has ended, answering nothing more. */
export async function finishRun(run: Run): Promise<void> {
	await nextEvent(run);
}

function failureText(run: Run): string {
	const failure = run.failure as { name?: unknown; message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.name ?? '')} ${String(failure.message ?? failure)}`;
}

/** The run has ended without failing, and its static data was saved. */
export function expectFinished(run: Run): void {
	expect(run.settled, `${run.node.name} still waits for an answer from MET`).toBe(true);
	expect(run.failure, `${run.node.name} failed${failureText(run)}`).toBeUndefined();
	expect(run.saveFailure, 'the static data of the node could not be saved as JSON').toBeUndefined();
}

// Requests

/** Exactly one request in the run, and exactly one If-Modified-Since header, with this value. */
export function expectOneRequestWithIfModifiedSince(run: Run, value: string): void {
	expect(run.requests.length, `number of requests ${run.node.name} sent in its last run`).toBe(1);
	const headers = (run.requests[0] as Record<string, unknown>).headers;
	const values =
		headers !== null && typeof headers === 'object'
			? Object.entries(headers as Record<string, unknown>)
					.filter(([key, given]) => key.toLowerCase() === 'if-modified-since' && given !== undefined)
					.map(([, given]) => given)
			: [];
	expect(values, 'the If-Modified-Since headers of the request').toStrictEqual([value]);
}

// Output

/** Every item of every output of the run, in order. The run must have ended without failing. */
export function outputItems(run: Run): Array<Record<string, unknown>> {
	expectFinished(run);
	const output = run.output;
	expect(Array.isArray(output), 'execute returns an array of outputs').toBe(true);
	const items: Array<Record<string, unknown>> = [];
	for (const branch of output as unknown[]) {
		expect(Array.isArray(branch), 'each output is an array of items').toBe(true);
		items.push(...(branch as Array<Record<string, unknown>>));
	}
	return items;
}

/** The json of the one item of the run. */
export function onlyItem(run: Run): Record<string, unknown> {
	const items = outputItems(run);
	expect(items.length, 'number of output items').toBe(1);
	const item = items[0] as { json?: unknown };
	expect(item !== null && typeof item === 'object', 'the output item is an object').toBe(true);
	expect(item.json !== null && typeof item.json === 'object', 'the output item has json').toBe(true);
	expect('error' in (item.json as object), 'the output item is an error item').toBe(false);
	return item.json as Record<string, unknown>;
}

/** The run ended without failing and gave no error item. */
export function expectNoFailure(run: Run): void {
	for (const [index, item] of outputItems(run).entries()) {
		const json = (item as { json?: unknown }).json;
		const failed = json !== null && typeof json === 'object' && 'error' in json;
		expect(failed, `output item ${index + 1} is an error item`).toBe(false);
	}
}

export function itemSource(run: Run): Record<string, unknown> {
	const source = onlyItem(run).source;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	return source as Record<string, unknown>;
}

/** A time in source: an ISO 8601 UTC string, with or without fractions of a second, for the instant. */
export function expectIsoInstant(value: unknown, at: string, what: string): void {
	expect(typeof value, `${what} is a string`).toBe('string');
	expect(value as string, `${what} is ISO 8601 UTC`).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?Z$/);
	expect(new Date(Date.parse(value as string)).toISOString(), what).toBe(new Date(at).toISOString());
}

// The store

interface StoredEntry {
	url?: unknown;
	nextAllowedAt?: unknown;
}

/** The one entry of the store of the node for the URL. */
export async function entryFor(workflowNode: WorkflowNode, url: string): Promise<StoredEntry> {
	const store = (await import(/* @vite-ignore */ pathToFileURL(repoFile(storeModule)).href)) as {
		storedEntries?: unknown;
	};
	expect(typeof store.storedEntries, `${storeModule} exports a function storedEntries`).toBe('function');
	const entries = (store.storedEntries as (staticData: unknown) => unknown)(JSON.parse(workflowNode.staticData));
	expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
	const found = (entries as StoredEntry[]).filter(
		(entry) => entry !== null && typeof entry === 'object' && entry.url === url,
	);
	expect(found.length, `number of entries for ${url} in the store of ${workflowNode.name}`).toBe(1);
	return found[0] as StoredEntry;
}

/** A stored time: milliseconds since 1970, or a string Date.parse reads, for the instant. */
export function expectStoredInstant(value: unknown, at: string, what: string): void {
	const valid = typeof value === 'number' || typeof value === 'string';
	expect(valid, `${what} is a string or a number`).toBe(true);
	const time = typeof value === 'number' ? value : Date.parse(value as string);
	expect(Number.isFinite(time), `${what} is a readable time`).toBe(true);
	expect(new Date(time).toISOString(), what).toBe(new Date(at).toISOString());
}
