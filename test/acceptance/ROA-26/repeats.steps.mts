// Step definitions for test/acceptance/ROA-26/repeats.feature (R-CA-06 to R-CA-09).
// See README.md in this directory for what the tests rely on.
//
// The node is found as in ROA-11 and run with a fake execution context of its own here. Each
// workflow node has its own workflow static data, kept as JSON text between runs, as n8n saves it.
// A request the node sends waits until a step answers it, so a scenario can look at the request
// before MET's answer arrives. The store is read with storedEntries from
// nodes/MetNorwayWeather/store.ts, as in ROA-25. The clock is vitest's fake Date. Nothing here
// reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const storeModule = 'nodes/MetNorwayWeather/store.ts';
const backgroundNode = 'MET Norway Weather';
const secondNode = 'Second MET Norway Weather';
// The normalised URL of the Background request (ROA-25).
const backgroundUrl = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221';
// The 304 of criterion 5.
const notModifiedDate = 'Thu, 03 Dec 2026 21:51:47 GMT';
const notModifiedExpires = 'Thu, 03 Dec 2026 21:51:22 GMT';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

// Values as the scenario gives them, keyed by display name. Option values are option names.
type Settings = Record<string, string | number>;

interface WorkflowNode {
	name: string;
	settings: Settings;
	// The node's workflow static data as JSON text, as it was saved after the last run.
	staticData: string;
}

interface Pending {
	resolve: (response: unknown) => void;
	reject: (failure: unknown) => void;
}

// One execution of one node.
interface Run {
	node: WorkflowNode;
	// The options of each request sent in this run, in order.
	requests: Array<Record<string, unknown>>;
	// The request that waits for its answer, if any.
	pending?: Pending;
	settled: boolean;
	output?: unknown;
	failure?: unknown;
	saveFailure?: unknown;
	done: Promise<void>;
	waiters: Array<() => void>;
}

interface Roa26 {
	nodes: Map<string, WorkflowNode>;
	globalStaticData: string;
	clock?: string;
	fakeClock: boolean;
	runs: Run[];
}

interface State {
	roa26?: Roa26;
}

// What storedEntries gives for one entry. See README.md.
interface StoredEntry {
	url?: unknown;
	body?: unknown;
	status?: unknown;
	lastModified?: unknown;
	fetchedAt?: unknown;
	expires?: unknown;
	date?: unknown;
	receivedAt?: unknown;
	revalidatedAt?: unknown;
	nextAllowedAt?: unknown;
}

function stateOf(state: State): Roa26 {
	state.roa26 ??= { nodes: new Map(), globalStaticData: '{}', fakeClock: false, runs: [] };
	return state.roa26;
}

function nodeNamed(roa26: Roa26, name: string): WorkflowNode {
	const node = roa26.nodes.get(name);
	expect(node, `the workflow has a node named ${name}`).toBeDefined();
	return node as WorkflowNode;
}

// The clock

function setClock(roa26: Roa26, at: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date'] });
	}
	roa26.fakeClock = true;
	roa26.clock = at;
	vi.setSystemTime(new Date(at));
}

After(async (state: State) => {
	const roa26 = state.roa26;
	if (roa26 === undefined) {
		return;
	}
	// A request left without an answer fails on the network, so that the run ends.
	for (const run of roa26.runs) {
		if (run.pending !== undefined) {
			const pending = run.pending;
			run.pending = undefined;
			pending.reject(new Error('The scenario ended before MET answered'));
		}
		await run.done;
	}
	if (roa26.fakeClock) {
		vi.useRealTimers();
		roa26.fakeClock = false;
	}
});

// Recorded responses and answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

// A file under test/fixtures/ found by its name, such as lf-compact-bergen.json.
function fixturePath(name: string): string {
	for (const dir of readdirSync(repoFile('test/fixtures'), { withFileTypes: true })) {
		if (dir.isDirectory() && existsSync(repoFile(`test/fixtures/${dir.name}/${name}`))) {
			return `test/fixtures/${dir.name}/${name}`;
		}
	}
	throw new Error(`No recorded file named ${name} under test/fixtures/`);
}

function fixtureMeta(recording: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(fixturePath(`${recording}.meta.json`)), 'utf8')) as FixtureMeta;
}

function fixtureBytes(file: string): Buffer {
	return readFileSync(repoFile(fixturePath(file)));
}

function parsedFixture(file: string): unknown {
	return JSON.parse(fixtureBytes(file).toString('utf8')) as unknown;
}

// An answer with these headers, the body gzip-compressed when content-encoding is gzip, and
// content-length set to the length of the bytes sent.
function answerOf(statusCode: number, headers: Record<string, string>, plain: Buffer): Answer {
	const sent = { ...headers };
	const body = sent['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	sent['content-length'] = String(body.length);
	return { statusCode, headers: sent, body };
}

function recordedAnswer(recording: string): Answer {
	const meta = fixtureMeta(recording);
	return answerOf(meta.response.status, meta.response.headers, fixtureBytes(`${recording}.json`));
}

// The 304 of criterion 5: only Date and Expires, and no body at all.
function notModifiedAnswer(): Answer {
	return {
		statusCode: 304,
		headers: { date: notModifiedDate, expires: notModifiedExpires },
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
	// with that value, else the one with that name ignoring case. A text field gets the text and
	// any other field a number.
	setByDisplayName(displayName: string, given: string | number): void {
		const shown = this.properties.filter(
			(property) => property.displayName === displayName && this.isShown(property),
		);
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const text = String(given);
			const options = optionsOf(property);
			const option =
				options.find((candidate) => candidate.name === text) ??
				options.find((candidate) => candidate.value === text) ??
				options.find((candidate) => String(candidate.name).toLowerCase() === text.toLowerCase());
			expect(option, `parameter ${displayName} offers no option ${text}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else if (property.type === 'string') {
			this.values[name] = String(given);
		} else {
			this.values[name] = typeof given === 'number' ? given : Number(given);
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

const settingOrder = ['Resource', 'Operation', 'Detail', 'Latitude', 'Longitude', 'Altitude', 'Output'];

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

// Starts one run of the node at the time on the clock, and returns once the run has ended or has
// sent a request that waits for its answer.
async function startRun(roa26: Roa26, workflowNode: WorkflowNode): Promise<Run> {
	for (const earlier of roa26.runs) {
		expect(earlier.settled, `an earlier run of ${earlier.node.name} still waits for an answer from MET`).toBe(true);
	}
	expect(roa26.clock, 'the scenario has not set the clock').toBeDefined();
	setClock(roa26, roa26.clock as string);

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
		id: `roa-26-${workflowNode.name.replace(/\W+/g, '-').toLowerCase()}`,
		name: workflowNode.name,
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};

	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(workflowNode.staticData) as Record<string, unknown>,
		global: JSON.parse(roa26.globalStaticData) as Record<string, unknown>,
	};

	const run: Run = {
		node: workflowNode,
		requests: [],
		settled: false,
		done: Promise.resolve(),
		waiters: [],
	};

	const send = (options: unknown): Promise<unknown> => {
		// A copy, so that a later change to the options or their headers is not seen here.
		const sent = { ...((options ?? {}) as Record<string, unknown>) };
		if (sent.headers !== null && typeof sent.headers === 'object') {
			sent.headers = { ...(sent.headers as Record<string, unknown>) };
		}
		run.requests.push(sent);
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

	roa26.runs.push(run);
	run.done = (async () => {
		try {
			run.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		} catch (failure) {
			run.failure = failure;
		}
		// n8n saves static data as JSON, whether or not the node failed.
		try {
			workflowNode.staticData = JSON.stringify(staticData.node ?? {});
			roa26.globalStaticData = JSON.stringify(staticData.global ?? {});
		} catch (failure) {
			run.saveFailure = failure;
		}
		run.settled = true;
		wake(run);
	})();

	await nextEvent(run);
	return run;
}

function lastRun(roa26: Roa26): Run {
	const run = roa26.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

// Answers the request that waits, then returns once the run has ended or sent another request.
async function answerRequest(run: Run, answer: Answer): Promise<void> {
	expect(run.pending, `${run.node.name} has no request that waits for an answer`).toBeDefined();
	const pending = run.pending as Pending;
	run.pending = undefined;
	pending.resolve({
		statusCode: answer.statusCode,
		statusMessage: '',
		headers: { ...answer.headers },
		body: Buffer.from(answer.body),
	});
	await nextEvent(run);
}

function failureText(run: Run): string {
	const failure = run.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.message ?? failure)}`;
}

// The run has ended without failing, and its static data was saved.
function expectFinished(run: Run): void {
	expect(run.settled, `${run.node.name} still waits for an answer from MET`).toBe(true);
	expect(run.failure, `${run.node.name} failed${failureText(run)}`).toBeUndefined();
	expect(run.saveFailure, 'the static data of the node could not be saved as JSON').toBeUndefined();
}

async function runAndAnswer(roa26: Roa26, workflowNode: WorkflowNode, at: string, answer: Answer): Promise<void> {
	setClock(roa26, at);
	const run = await startRun(roa26, workflowNode);
	await answerRequest(run, answer);
	expectFinished(run);
}

// Requests

// The full URL of a request, from its url, baseURL and qs options.
function requestUrl(options: Record<string, unknown>): URL {
	expect(typeof options.url, 'the request has a url').toBe('string');
	const base = typeof options.baseURL === 'string' ? options.baseURL : undefined;
	const url = base === undefined ? new URL(options.url as string) : new URL(options.url as string, base);
	const qs = options.qs;
	if (qs !== null && typeof qs === 'object') {
		for (const [name, value] of Object.entries(qs as Record<string, unknown>)) {
			if (value !== undefined) {
				url.searchParams.append(name, String(value));
			}
		}
	}
	return url;
}

// The defined values of the headers named `name` in any letter case.
function headerValues(options: Record<string, unknown>, name: string): unknown[] {
	const headers = options.headers;
	if (headers === null || typeof headers !== 'object') {
		return [];
	}
	return Object.entries(headers as Record<string, unknown>)
		.filter(([key, value]) => key.toLowerCase() === name.toLowerCase() && value !== undefined)
		.map(([, value]) => value);
}

function expectNoRequest(run: Run): void {
	expect(
		run.requests.map((options) => String(options.url)),
		`the requests ${run.node.name} sent in its last run`,
	).toStrictEqual([]);
}

function onlyRequest(run: Run): Record<string, unknown> {
	expect(run.requests.length, `number of requests ${run.node.name} sent in its last run`).toBe(1);
	return run.requests[0] as Record<string, unknown>;
}

function expectRequestFor(run: Run, path: string, lat: string, lon: string, altitude: string): void {
	const url = requestUrl(onlyRequest(run));
	expect(url.protocol, 'the scheme of the request').toBe('https:');
	expect(url.host, 'the host of the request').toBe('api.met.no');
	const fullPath = path.startsWith('/weatherapi/') ? path : `/weatherapi${path}`;
	expect(url.pathname, 'the path of the request').toBe(fullPath);
	const query = [...url.searchParams.entries()].sort(([first], [second]) => first.localeCompare(second));
	expect(query, 'the query of the request').toStrictEqual([
		['altitude', altitude],
		['lat', lat],
		['lon', lon],
	]);
}

function expectIfModifiedSince(run: Run, value: string): void {
	expect(headerValues(onlyRequest(run), 'If-Modified-Since'), 'the If-Modified-Since headers of the request').toStrictEqual([
		value,
	]);
}

function expectNoIfModifiedSince(run: Run): void {
	expect(headerValues(onlyRequest(run), 'If-Modified-Since'), 'the If-Modified-Since headers of the request').toStrictEqual(
		[],
	);
}

// Output

function onlyItem(run: Run): Record<string, unknown> {
	expectFinished(run);
	const output = run.output;
	expect(Array.isArray(output), 'execute returns an array of outputs').toBe(true);
	const items = (output as unknown[])[0];
	expect(Array.isArray(items), 'the first output is an array of items').toBe(true);
	expect((items as unknown[]).length, 'number of output items').toBe(1);
	const item = (items as unknown[])[0] as { json?: unknown };
	expect(item !== null && typeof item === 'object', 'the output item is an object').toBe(true);
	expect(item.json !== null && typeof item.json === 'object', 'the output item has json').toBe(true);
	return item.json as Record<string, unknown>;
}

function itemSource(run: Run): Record<string, unknown> {
	const source = onlyItem(run).source;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	return source as Record<string, unknown>;
}

// A time in source: an ISO 8601 UTC string, with or without fractions of a second, for the instant.
function expectIsoInstant(value: unknown, at: string, what: string): void {
	expect(typeof value, `${what} is a string`).toBe('string');
	expect(value as string, `${what} is ISO 8601 UTC`).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?Z$/);
	expect(new Date(Date.parse(value as string)).toISOString(), what).toBe(new Date(at).toISOString());
}

function expectFromStore(run: Run, fromStore: boolean): void {
	expect(itemSource(run).fromStore, 'source.fromStore').toBe(fromStore);
}

// Reading the store

async function entryFor(workflowNode: WorkflowNode, url: string): Promise<StoredEntry> {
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

function expectStoredInstant(value: unknown, at: string, what: string): void {
	const valid = typeof value === 'number' || typeof value === 'string';
	expect(valid, `${what} is a string or a number`).toBe(true);
	const time = typeof value === 'number' ? value : Date.parse(value as string);
	expect(Number.isFinite(time), `${what} is a readable time`).toBe(true);
	expect(new Date(time).toISOString(), what).toBe(new Date(at).toISOString());
}

// Background

Given(
	new RegExp(
		`^a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude ${number}, Longitude ${number}, Altitude ${number}, Detail "(Compact|Complete)" and Raw output$`,
	),
	(state: State, latitude: string, longitude: string, altitude: string, detail: string) => {
		stateOf(state).nodes.set(backgroundNode, {
			name: backgroundNode,
			settings: {
				Resource: 'Forecast',
				Operation: 'Get',
				Detail: detail,
				Latitude: latitude,
				Longitude: longitude,
				Altitude: altitude,
				Output: 'Raw',
			},
			staticData: '{}',
		});
	},
);

Given(new RegExp(`^the node ran at ${instant} with an empty store$`), async (state: State, at: string) => {
	const roa26 = stateOf(state);
	const node = nodeNamed(roa26, backgroundNode);
	node.staticData = '{}';
	setClock(roa26, at);
	await startRun(roa26, node);
});

Given(/^MET answered that request with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	const run = lastRun(stateOf(state));
	await answerRequest(run, recordedAnswer(recording));
	expectFinished(run);
});

Given('that first request carried no If-Modified-Since header', (state: State) => {
	const roa26 = stateOf(state);
	expect(roa26.runs.length, 'number of runs so far').toBe(1);
	expectNoIfModifiedSince(roa26.runs[0] as Run);
});

Given(new RegExp(`^the next allowed time for the URL is therefore ${instant}$`), async (state: State, at: string) => {
	const entry = await entryFor(nodeNamed(stateOf(state), backgroundNode), backgroundUrl);
	expectStoredInstant(entry.nextAllowedAt, at, 'the next allowed time');
});

// Given

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	setClock(stateOf(state), at);
});

Given('a second node, separate from the background node, with the same parameters and an empty store', (state: State) => {
	const roa26 = stateOf(state);
	const background = nodeNamed(roa26, backgroundNode);
	roa26.nodes.set(secondNode, { name: secondNode, settings: { ...background.settings }, staticData: '{}' });
});

Given(
	new RegExp(
		`^the second node ran at ${instant} and MET answered 200 with the body of ([a-z0-9-]+\\.json), Date "([^"]*)", Expires "([^"]*)" and Last-Modified "([^"]*)"$`,
	),
	async (state: State, at: string, file: string, date: string, expires: string, lastModified: string) => {
		const roa26 = stateOf(state);
		const answer = answerOf(
			200,
			{ 'content-type': 'application/json', date, expires, 'last-modified': lastModified },
			fixtureBytes(file),
		);
		await runAndAnswer(roa26, nodeNamed(roa26, secondNode), at, answer);
	},
);

Given(
	new RegExp(
		`^the second node ran at ${instant} and MET answered with status (\\d{3}), the body of ([a-z0-9-]+)\\.json and the recorded headers of ([a-z0-9-]+), including Last-Modified "([^"]*)"$`,
	),
	async (state: State, at: string, status: string, bodyRecording: string, headerRecording: string, lastModified: string) => {
		const roa26 = stateOf(state);
		const meta = fixtureMeta(headerRecording);
		expect(meta.response.headers['last-modified'], `the recorded Last-Modified of ${headerRecording}`).toBe(lastModified);
		const answer = answerOf(Number(status), meta.response.headers, fixtureBytes(`${bodyRecording}.json`));
		await runAndAnswer(roa26, nodeNamed(roa26, secondNode), at, answer);
	},
);

Given(new RegExp(`^the node received the 304 of scenario 5 at ${instant}$`), async (state: State, at: string) => {
	const roa26 = stateOf(state);
	await runAndAnswer(roa26, nodeNamed(roa26, backgroundNode), at, notModifiedAnswer());
});

// When

When('the node runs again with the same parameters', async (state: State) => {
	const roa26 = stateOf(state);
	await startRun(roa26, nodeNamed(roa26, backgroundNode));
});

When('the second node runs again with the same parameters', async (state: State) => {
	const roa26 = stateOf(state);
	await startRun(roa26, nodeNamed(roa26, secondNode));
});

When(new RegExp(`^the node runs again at ${instant}$`), async (state: State, at: string) => {
	const roa26 = stateOf(state);
	setClock(roa26, at);
	await startRun(roa26, nodeNamed(roa26, backgroundNode));
});

When(new RegExp(`^the second node runs again at ${instant}$`), async (state: State, at: string) => {
	const roa26 = stateOf(state);
	setClock(roa26, at);
	await startRun(roa26, nodeNamed(roa26, secondNode));
});

When(
	new RegExp(
		`^the node runs with Latitude ${number}, Longitude ${number}, Altitude ${number} and Detail "(Compact|Complete)"$`,
	),
	async (state: State, latitude: string, longitude: string, altitude: string, detail: string) => {
		const roa26 = stateOf(state);
		const node = nodeNamed(roa26, backgroundNode);
		node.settings = { ...node.settings, Latitude: latitude, Longitude: longitude, Altitude: altitude, Detail: detail };
		await startRun(roa26, node);
	},
);

When(
	/^MET answers with the recorded response ([a-z0-9-]+) \(status 200, new data\)$/,
	async (state: State, recording: string) => {
		const answer = recordedAnswer(recording);
		expect(answer.statusCode, `the recorded status of ${recording}`).toBe(200);
		await answerRequest(lastRun(stateOf(state)), answer);
	},
);

When(
	/^MET answers with this described response: status 304, empty body, Date "([^"]*)", Expires "([^"]*)", no Last-Modified header$/,
	async (state: State, date: string, expires: string) => {
		await answerRequest(lastRun(stateOf(state)), {
			statusCode: 304,
			headers: { date, expires },
			body: Buffer.alloc(0),
		});
	},
);

// Then: requests

Then('no request is sent', (state: State) => {
	expectNoRequest(lastRun(stateOf(state)));
});

Then('one request is sent', (state: State) => {
	onlyRequest(lastRun(stateOf(state)));
});

Then(
	new RegExp(`^one request is sent for "([^"]+)" with lat ${number}, lon ${number} and altitude ${number}$`),
	(state: State, path: string, lat: string, lon: string, altitude: string) => {
		expectRequestFor(lastRun(stateOf(state)), path, lat, lon, altitude);
	},
);

Then(
	new RegExp(
		`^one request is sent for (/[a-z0-9./-]+) with lat ${number}, lon ${number} and altitude ${number}, and MET answers with the recorded response ([a-z0-9-]+)$`,
	),
	async (state: State, path: string, lat: string, lon: string, altitude: string, recording: string) => {
		const run = lastRun(stateOf(state));
		expectRequestFor(run, path, lat, lon, altitude);
		await answerRequest(run, recordedAnswer(recording));
	},
);

Then(/^the request carries the header If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(stateOf(state)), value);
});

Then(/^one request is sent with the header If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(stateOf(state)), value);
});

Then('the request carries no If-Modified-Since header', (state: State) => {
	expectNoIfModifiedSince(lastRun(stateOf(state)));
});

Then("no request is sent and the item's source.fromStore is true", (state: State) => {
	const run = lastRun(stateOf(state));
	expectNoRequest(run);
	expectFromStore(run, true);
});

// Then: output

Then(
	/^the node outputs one item whose data has the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	(state: State, file: string) => {
		const item = onlyItem(lastRun(stateOf(state)));
		expect(item.data, 'the data of the item').toStrictEqual(parsedFixture(file));
	},
);

Then(/^the item's source\.fromStore is (true|false)$/, (state: State, value: string) => {
	expectFromStore(lastRun(stateOf(state)), value === 'true');
});

Then(new RegExp(`^the item's source\\.fetchedAt is "${instant}"$`), (state: State, at: string) => {
	expectIsoInstant(itemSource(lastRun(stateOf(state))).fetchedAt, at, 'source.fetchedAt');
});

Then(new RegExp(`^the item's source\\.revalidatedAt is "${instant}"$`), (state: State, at: string) => {
	expectIsoInstant(itemSource(lastRun(stateOf(state))).revalidatedAt, at, 'source.revalidatedAt');
});

Then("the item's source.revalidatedAt is null", (state: State) => {
	const source = itemSource(lastRun(stateOf(state)));
	expect('revalidatedAt' in source, 'source has revalidatedAt').toBe(true);
	expect(source.revalidatedAt, 'source.revalidatedAt').toBeNull();
});

Then(/^the item's source\.lastModified is "([^"]*)"$/, (state: State, value: string) => {
	expect(itemSource(lastRun(stateOf(state))).lastModified, 'source.lastModified').toBe(value);
});

Then(
	new RegExp(`^the item's source\\.fromStore is true and source\\.revalidatedAt is "${instant}"$`),
	(state: State, at: string) => {
		const run = lastRun(stateOf(state));
		expectFromStore(run, true);
		expectIsoInstant(itemSource(run).revalidatedAt, at, 'source.revalidatedAt');
	},
);

// Then: the store

Then(
	new RegExp(
		`^the store entry for the URL still holds the body of ([a-z0-9-]+\\.json), status (\\d{3}), Last-Modified "([^"]*)" and fetchedAt ${instant}$`,
	),
	async (state: State, file: string, status: string, lastModified: string, at: string) => {
		const entry = await entryFor(nodeNamed(stateOf(state), backgroundNode), backgroundUrl);
		expect(entry.body, 'the stored body').toStrictEqual(parsedFixture(file));
		expect(entry.status, 'the stored status').toBe(Number(status));
		expect(entry.lastModified, 'the stored Last-Modified').toBe(lastModified);
		expectStoredInstant(entry.fetchedAt, at, 'fetchedAt');
	},
);

Then(
	new RegExp(`^the entry now holds Expires "([^"]*)", Date "([^"]*)" and the receipt time ${instant}$`),
	async (state: State, expires: string, date: string, at: string) => {
		const entry = await entryFor(nodeNamed(stateOf(state), backgroundNode), backgroundUrl);
		expect(entry.expires, 'the stored Expires').toBe(expires);
		expect(entry.date, 'the stored Date').toBe(date);
		expectStoredInstant(entry.receivedAt, at, 'the receipt time');
	},
);

Then(new RegExp(`^the entry holds revalidatedAt ${instant}$`), async (state: State, at: string) => {
	const entry = await entryFor(nodeNamed(stateOf(state), backgroundNode), backgroundUrl);
	expectStoredInstant(entry.revalidatedAt, at, 'revalidatedAt');
});

Then(new RegExp(`^the entry holds the next allowed time ${instant}$`), async (state: State, at: string) => {
	const entry = await entryFor(nodeNamed(stateOf(state), backgroundNode), backgroundUrl);
	expectStoredInstant(entry.nextAllowedAt, at, 'the next allowed time');
});
