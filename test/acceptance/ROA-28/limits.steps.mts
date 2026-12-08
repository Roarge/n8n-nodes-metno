// Step definitions for test/acceptance/ROA-28/limits.feature (R-CA-12 to R-CA-14, R-ER-13 to R-ER-15).
// See README.md in this directory for what the tests rely on.
//
// The node is found as in ROA-11 and run with a fake execution context of its own here. Its
// workflow static data is kept as JSON text between runs, as n8n saves it. A run that a step
// starts is carried out when the next step needs it, so that a following "MET answers" step can
// give the answer first. During a run, Date and the timers are vitest's fakes, and the fake clock
// moves on whenever the node waits for a timer, so the spacing of requests costs no real time.
// Between runs the timers are real. The store is read with storedEntries from
// nodes/MetNorwayWeather/store.ts, as in ROA-25. Nothing here reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When, type DataTable } from 'quickpickle';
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
const nodeName = 'MET Norway Weather';
const forecastLongitude = '5.3221';
// Real time a step may take. A run of 199 items does real work for each.
const stepTimeoutMs = 60_000;
// Fake time a run may take, and real time the loop that drives it may take.
const fakeRunLimitMs = 10 * 60_000;
const realRunLimitMs = 50_000;

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

type Responder = (url: URL) => Answer;

// Values as the scenario gives them, keyed by display name. Option values are option names.
type Settings = Record<string, string>;

// A run a step has asked for, carried out when the next step needs it.
interface Prepared {
	items: Settings[];
	at: string;
	responder: Responder;
}

interface Run {
	items: Settings[];
	requests: URL[];
	settled: boolean;
	output?: unknown;
	failure?: unknown;
	saveFailure?: unknown;
}

interface Roa28 {
	settings: Settings;
	staticData: string;
	globalStaticData: string;
	clock?: string;
	alertId?: string;
	prepared?: Prepared;
	runs: Run[];
	largeBody?: unknown;
}

interface State {
	roa28?: Roa28;
	config: { stepTimeout: number };
}

function stateOf(state: State): Roa28 {
	state.config.stepTimeout = stepTimeoutMs;
	state.roa28 ??= { settings: {}, staticData: '{}', globalStaticData: '{}', runs: [] };
	return state.roa28;
}

// Recorded responses and answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
	body_file: string;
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

function fixtureBytes(file: string): Buffer {
	return readFileSync(repoFile(fixturePath(file)));
}

function parsedFixture(file: string): unknown {
	return JSON.parse(fixtureBytes(file).toString('utf8')) as unknown;
}

// The status and headers of X.meta.json, the body gzip-compressed, content-length its length.
function recordedAnswer(recording: string): Answer {
	const meta = JSON.parse(fixtureBytes(`${recording}.meta.json`).toString('utf8')) as FixtureMeta;
	const headers: Record<string, string> = { ...meta.response.headers, 'content-encoding': 'gzip' };
	const body = gzipSync(fixtureBytes(meta.body_file));
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// The ordinary answer: status 200, Date the clock at the request, Expires one minute later.
function jsonAnswer(plain: Buffer): Answer {
	const now = Date.now();
	return {
		statusCode: 200,
		headers: {
			'content-type': 'application/json',
			date: new Date(now).toUTCString(),
			expires: new Date(now + 60_000).toUTCString(),
			'content-length': String(plain.length),
		},
		body: plain,
	};
}

const ordinaryAnswer: Responder = () => jsonAnswer(fixtureBytes('lf-compact-bergen.json'));

function textAnswer(status: number, contentType: string, text: string): Responder {
	const body = Buffer.from(text, 'utf8');
	return () => ({
		statusCode: status,
		headers: { 'content-type': contentType, 'content-length': String(body.length) },
		body,
	});
}

const largeBodies = new Map<number, Buffer>();

// A valid JSON body of about `size` bytes, with no whitespace outside strings:
// lf-complete-bergen.json with its properties.timeseries list repeated until it reaches that size.
function bodyOfSize(size: number): Buffer {
	const known = largeBodies.get(size);
	if (known !== undefined) {
		return known;
	}
	const base = parsedFixture('lf-complete-bergen.json') as { properties: { timeseries: unknown[] } };
	const series = base.properties.timeseries;
	const list = [...series];
	let length = Buffer.byteLength(JSON.stringify(base));
	for (let index = 0; length < size - 500; index += 1) {
		const entry = series[index % series.length];
		list.push(entry);
		length += Buffer.byteLength(JSON.stringify(entry)) + 1;
	}
	const bytes = Buffer.from(JSON.stringify({ ...base, properties: { ...base.properties, timeseries: list } }), 'utf8');
	expect(Math.abs(bytes.length - size), `the made-up body is within 1000 bytes of ${size}`).toBeLessThanOrEqual(1000);
	largeBodies.set(size, bytes);
	return bytes;
}

function largeAnswer(roa28: Roa28, size: number): Responder {
	const bytes = bodyOfSize(size);
	roa28.largeBody = JSON.parse(bytes.toString('utf8')) as unknown;
	return () => jsonAnswer(bytes);
}

// Parameters of the node

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of one input item, keyed by parameter name, as n8n holds them.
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
	setByDisplayName(displayName: string, given: string): void {
		const shown = this.properties.filter((property) => property.displayName === displayName && this.isShown(property));
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const options = optionsOf(property);
			const option =
				options.find((candidate) => candidate.name === given) ??
				options.find((candidate) => candidate.value === given) ??
				options.find((candidate) => String(candidate.name).toLowerCase() === given.toLowerCase());
			expect(option, `parameter ${displayName} offers no option ${given}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else if (property.type === 'string') {
			this.values[name] = given;
		} else {
			this.values[name] = Number(given);
		}
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}

	get(path: string, fallback: unknown, hasFallback: boolean): unknown {
		const [first, ...rest] = path.split('.');
		let current: unknown = this.value(first as string);
		for (const key of rest) {
			current = current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined;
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

const settingOrder = [
	'Resource',
	'Operation',
	'Detail',
	'Latitude',
	'Longitude',
	'Altitude',
	'Output',
	'Alert ID or URL',
];

function forecastSettings(latitude: string, detail = 'Compact'): Settings {
	return {
		Resource: 'Forecast',
		Operation: 'Get',
		Detail: detail,
		Latitude: latitude,
		Longitude: forecastLongitude,
		Output: 'Raw',
	};
}

function alertSettings(id: string): Settings {
	return { Resource: 'Weather Alert', Operation: 'Get', 'Alert ID or URL': id };
}

// The latitudes first, first + step, ... up to last, written with the decimals of step.
function latitudes(count: string, first: string, last: string, step: string): string[] {
	const decimals = (step.split('.')[1] ?? '').length;
	const scale = 10 ** decimals;
	const from = Math.round(Number(first) * scale);
	const to = Math.round(Number(last) * scale);
	const by = Math.round(Number(step) * scale);
	const list: string[] = [];
	for (let value = from; value <= to; value += by) {
		list.push((value / scale).toFixed(decimals));
	}
	expect(list.length, `latitudes from ${first} to ${last} in steps of ${step}`).toBe(Number(count));
	return list;
}

// Running the node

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

function prepare(roa28: Roa28, items: Settings[], at: string): void {
	expect(roa28.prepared, 'an earlier run has not been carried out').toBeUndefined();
	roa28.clock = at;
	roa28.prepared = { items, at, responder: ordinaryAnswer };
}

function answerPrepared(roa28: Roa28, responder: Responder): void {
	expect(roa28.prepared, 'there is no run for MET to answer').toBeDefined();
	(roa28.prepared as Prepared).responder = responder;
}

function realTurn(): Promise<void> {
	return new Promise((resolve) => {
		setImmediate(resolve);
	});
}

// Carries out the run a step has asked for, if any.
async function flush(roa28: Roa28): Promise<void> {
	const prepared = roa28.prepared;
	if (prepared === undefined) {
		return;
	}
	roa28.prepared = undefined;

	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const parameters = prepared.items.map((settings) => {
		const itemParameters = new NodeParameters(properties as NodeProperty[]);
		for (const displayName of settingOrder) {
			const given = settings[displayName];
			if (given !== undefined) {
				itemParameters.setByDisplayName(displayName, given);
			}
		}
		return itemParameters;
	});

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-28-met-norway-weather',
		name: nodeName,
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (parameters[0] as NodeParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};

	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(roa28.staticData) as Record<string, unknown>,
		global: JSON.parse(roa28.globalStaticData) as Record<string, unknown>,
	};
	const run: Run = { items: prepared.items, requests: [], settled: false };

	const send = async (options: unknown): Promise<unknown> => {
		const url = requestUrl((options ?? {}) as Record<string, unknown>);
		run.requests.push(url);
		const answer = prepared.responder(url);
		return { statusCode: answer.statusCode, statusMessage: '', headers: { ...answer.headers }, body: Buffer.from(answer.body) };
	};

	const parametersOf = (itemIndex: number): NodeParameters => {
		const found = parameters[itemIndex];
		if (found === undefined) {
			throw new Error(`No input item ${itemIndex}`);
		}
		return found;
	};

	const context = {
		getInputData: () => prepared.items.map(() => ({ json: {} })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) =>
			parametersOf(itemIndex).get(name, rest[0], rest.length > 0),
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

	roa28.runs.push(run);
	vi.useFakeTimers({
		toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
	});
	try {
		vi.setSystemTime(new Date(prepared.at));
		const fakeDeadline = Date.now() + fakeRunLimitMs;
		const realStart = process.hrtime();
		const done = (async () => {
			try {
				run.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
			} catch (failure) {
				run.failure = failure;
			}
			run.settled = true;
		})();
		while (!run.settled) {
			if (vi.getTimerCount() > 0) {
				await vi.advanceTimersToNextTimerAsync();
			} else {
				await realTurn();
			}
			const [seconds, nanoseconds] = process.hrtime(realStart);
			const realMs = seconds * 1000 + nanoseconds / 1_000_000;
			if (Date.now() > fakeDeadline || realMs > realRunLimitMs) {
				break;
			}
		}
		expect(run.settled, 'the run of the node ended').toBe(true);
		await done;
	} finally {
		vi.useRealTimers();
	}
	// n8n saves static data as JSON, whether or not the node failed.
	try {
		roa28.staticData = JSON.stringify(staticData.node ?? {});
		roa28.globalStaticData = JSON.stringify(staticData.global ?? {});
	} catch (failure) {
		run.saveFailure = failure;
	}
	expect(run.saveFailure, 'the static data of the node could not be saved as JSON').toBeUndefined();
}

async function startRun(roa28: Roa28, items: Settings[], at: string): Promise<void> {
	await flush(roa28);
	prepare(roa28, items, at);
}

async function runNow(roa28: Roa28, items: Settings[], at: string, responder: Responder): Promise<void> {
	await startRun(roa28, items, at);
	answerPrepared(roa28, responder);
	await flush(roa28);
}

function clockOf(roa28: Roa28): string {
	expect(roa28.clock, 'the scenario has not set the clock').toBeDefined();
	return roa28.clock as string;
}

async function lastRun(roa28: Roa28): Promise<Run> {
	await flush(roa28);
	const run = roa28.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

// Reading the outcome

function failureText(run: Run): string {
	const failure = run.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.message ?? failure)}`;
}

function outputItems(run: Run): Array<Record<string, unknown>> {
	expect(run.failure, `the node failed${failureText(run)}`).toBeUndefined();
	const output = run.output;
	expect(Array.isArray(output), 'execute returns an array of outputs').toBe(true);
	const items = (output as unknown[])[0];
	expect(Array.isArray(items), 'the first output is an array of items').toBe(true);
	expect((items as unknown[]).length, 'number of output items').toBe(run.items.length);
	return (items as unknown[]).map((item, index) => {
		const json = (item as { json?: unknown } | null)?.json;
		expect(json !== null && typeof json === 'object', `output item ${index + 1} has json`).toBe(true);
		return json as Record<string, unknown>;
	});
}

function onlyItem(run: Run): Record<string, unknown> {
	const items = outputItems(run);
	expect(items.length, 'number of output items').toBe(1);
	return items[0] as Record<string, unknown>;
}

function expectFromStore(run: Run): void {
	const source = onlyItem(run).source;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	expect((source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(true);
}

function expectNoRequest(run: Run): void {
	expect(
		run.requests.map((url) => url.href),
		'the requests sent in the last run',
	).toStrictEqual([]);
}

function expectRequests(run: Run, count: number): void {
	expect(
		run.requests.map((url) => url.href),
		'the requests sent in the last run',
	).toHaveLength(count);
}

function failureMessage(run: Run): string {
	expect(run.settled, 'the run ended').toBe(true);
	expect(run.failure, 'the run failed').toBeDefined();
	const message = (run.failure as { message?: unknown }).message;
	expect(typeof message, 'the error has a message').toBe('string');
	return message as string;
}

function expectInputError(run: Run): string {
	const message = failureMessage(run);
	expect(run.failure instanceof NodeOperationError, `the error is a NodeOperationError: ${message}`).toBe(true);
	expect(run.failure instanceof NodeApiError, `the error is not a NodeApiError: ${message}`).toBe(false);
	return message;
}

// The entries of the store that hold a body.
async function storedBodies(roa28: Roa28): Promise<Array<Record<string, unknown>>> {
	const store = (await import(/* @vite-ignore */ pathToFileURL(repoFile(storeModule)).href)) as {
		storedEntries?: unknown;
	};
	expect(typeof store.storedEntries, `${storeModule} exports a function storedEntries`).toBe('function');
	const entries = (store.storedEntries as (staticData: unknown) => unknown)(JSON.parse(roa28.staticData));
	expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
	return (entries as Array<Record<string, unknown> | null>).filter(
		(entry): entry is Record<string, unknown> =>
			entry !== null && typeof entry === 'object' && entry.body !== undefined && entry.body !== null,
	);
}

function latitudeOf(entry: Record<string, unknown>): string | null {
	return typeof entry.url === 'string' ? new URL(entry.url).searchParams.get('lat') : null;
}

// Given

Given(new RegExp(`^the clock reads ${instant}$`), async (state: State, at: string) => {
	const roa28 = stateOf(state);
	await flush(roa28);
	roa28.clock = at;
});

Given(new RegExp(`^a Forecast node with Latitude ${number} and an empty store$`), (state: State, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings(latitude);
	roa28.staticData = '{}';
});

Given(new RegExp(`^a Forecast node with Latitude ${number}$`), (state: State, latitude: string) => {
	stateOf(state).settings = forecastSettings(latitude);
});

Given('a Forecast node with an empty store', (state: State) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings('60.01');
	roa28.staticData = '{}';
});

Given('a MET Norway Weather node with an empty store', (state: State) => {
	const roa28 = stateOf(state);
	roa28.settings = {};
	roa28.staticData = '{}';
});

Given(
	'a MET Norway Weather node with Resource "Forecast", Operation "Get", Detail "Complete", Raw output and an empty store',
	(state: State) => {
		const roa28 = stateOf(state);
		roa28.settings = { Resource: 'Forecast', Operation: 'Get', Detail: 'Complete', Output: 'Raw' };
		roa28.staticData = '{}';
	},
);

Given(
	new RegExp(`^the node stored a body for that URL at ${instant}, with next allowed time ${instant}$`),
	async (state: State, at: string, nextAllowed: string) => {
		const roa28 = stateOf(state);
		await runNow(roa28, [roa28.settings], at, ordinaryAnswer);
		const run = await lastRun(roa28);
		expectRequests(run, 1);
		outputItems(run);
		const latitude = roa28.settings.Latitude as string;
		const entries = (await storedBodies(roa28)).filter((entry) => latitudeOf(entry) === latitude);
		expect(entries.length, `stored bodies for Latitude ${latitude}`).toBe(1);
		const stored = (entries[0] as Record<string, unknown>).nextAllowedAt;
		const time = typeof stored === 'number' ? stored : Date.parse(String(stored));
		expect(new Date(time).toISOString(), 'the next allowed time').toBe(new Date(nextAllowed).toISOString());
	},
);

// When: runs of the node with its current settings

When('the node runs and MET answers with a body of 600000 bytes', async (state: State) => {
	const roa28 = stateOf(state);
	await runNow(roa28, [roa28.settings], clockOf(roa28), largeAnswer(roa28, 600_000));
});

When(new RegExp(`^the node runs again at ${instant}$`), async (state: State, at: string) => {
	const roa28 = stateOf(state);
	await startRun(roa28, [roa28.settings], at);
});

When(
	/^the node runs and MET answers status (\d{3}) with Content-Type "([^"]*)" and body "([^"]*)"$/,
	async (state: State, status: string, contentType: string, text: string) => {
		const roa28 = stateOf(state);
		await runNow(roa28, [roa28.settings], clockOf(roa28), textAnswer(Number(status), contentType, text));
	},
);

When(
	/^the node runs and MET answers status (429) with Content-Type "([^"]*)", body "([^"]*)" and no Retry-After header$/,
	async (state: State, status: string, contentType: string, text: string) => {
		const roa28 = stateOf(state);
		await runNow(roa28, [roa28.settings], clockOf(roa28), textAnswer(Number(status), contentType, text));
	},
);

When(new RegExp(`^the node runs at ${instant} with Latitude ${number}$`), async (state: State, at: string, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings(latitude);
	await startRun(roa28, [roa28.settings], at);
});

When(
	new RegExp(`^the node runs at ${instant} with Latitude ${number}, for which nothing is stored$`),
	async (state: State, at: string, latitude: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		const stored = (await storedBodies(roa28)).filter((entry) => latitudeOf(entry) === latitude);
		expect(stored.length, `stored bodies for Latitude ${latitude}`).toBe(0);
		roa28.settings = forecastSettings(latitude);
		await startRun(roa28, [roa28.settings], at);
	},
);

// When: runs with new settings

When(new RegExp(`^it runs at ${instant} with Latitude ${number}$`), async (state: State, at: string, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings(latitude);
	await startRun(roa28, [roa28.settings], at);
});

When(
	new RegExp(`^it runs at ${instant} as a Forecast node with Latitude ${number}$`),
	async (state: State, at: string, latitude: string) => {
		const roa28 = stateOf(state);
		roa28.settings = forecastSettings(latitude);
		await startRun(roa28, [roa28.settings], at);
	},
);

When(
	new RegExp(`^it runs at ${instant} (?:as a Forecast node )?with (\\d+) input items, Latitude ${number} to ${number} in steps of ${number}$`),
	async (state: State, at: string, count: string, first: string, last: string, step: string) => {
		const roa28 = stateOf(state);
		const items = latitudes(count, first, last, step).map((latitude) => forecastSettings(latitude));
		roa28.settings = items[0] as Settings;
		await startRun(roa28, items, at);
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a body of (300000) bytes$`),
	async (state: State, at: string, latitude: string, size: string) => {
		const roa28 = stateOf(state);
		roa28.settings = forecastSettings(latitude);
		await runNow(roa28, [roa28.settings], at, largeAnswer(roa28, Number(size)));
		outputItems(await lastRun(roa28));
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the id "([^"]+)"$`),
	async (state: State, at: string, id: string) => {
		const roa28 = stateOf(state);
		roa28.alertId = id;
		roa28.settings = alertSettings(id);
		await startRun(roa28, [roa28.settings], at);
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the same id$`),
	async (state: State, at: string) => {
		const roa28 = stateOf(state);
		expect(roa28.alertId, 'an earlier step named the alert id').toBeDefined();
		roa28.settings = alertSettings(roa28.alertId as string);
		await startRun(roa28, [roa28.settings], at);
	},
);

When('it runs once with these input items:', async (state: State, table: DataTable) => {
	const roa28 = stateOf(state);
	const [header, ...rows] = table.raw().map((row) => row.map((cell) => String(cell).trim()));
	expect(header, 'the columns of the table').toStrictEqual(['latitude', 'longitude', 'altitude']);
	const items = rows.map(([latitude, longitude, altitude]) => {
		const item: Settings = { ...roa28.settings, Latitude: String(latitude), Longitude: String(longitude) };
		if (altitude !== undefined && altitude.trim() !== '') {
			item.Altitude = altitude.trim();
		}
		return item;
	});
	await startRun(roa28, items, clockOf(roa28));
});

When(new RegExp(`^it runs once with two input items, both with Latitude ${number}$`), async (state: State, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings(latitude);
	await startRun(roa28, [roa28.settings, { ...roa28.settings }], clockOf(roa28));
});

// When: answers to the run asked for in the step before

When(/^MET answers with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	const roa28 = stateOf(state);
	const answer = recordedAnswer(recording);
	answerPrepared(roa28, () => answer);
	await flush(roa28);
	const run = await lastRun(roa28);
	expectRequests(run, 1);
	outputItems(run);
});

When(
	/^MET answers the Bergen request with the recorded response ([a-z0-9-]+) and the Tokyo request with the recorded response ([a-z0-9-]+)$/,
	(state: State, bergen: string, tokyo: string) => {
		const bergenAnswer = recordedAnswer(bergen);
		const tokyoAnswer = recordedAnswer(tokyo);
		answerPrepared(stateOf(state), (url) => {
			const latitude = url.searchParams.get('lat') ?? '';
			if (latitude.startsWith('60.')) {
				return bergenAnswer;
			}
			expect(latitude.startsWith('35.'), `a request for Bergen or Tokyo, not for lat ${latitude}`).toBe(true);
			return tokyoAnswer;
		});
	},
);

When('MET answers with a body of 600000 bytes', (state: State) => {
	const roa28 = stateOf(state);
	answerPrepared(roa28, largeAnswer(roa28, 600_000));
});

// Then: requests

Then('no request is sent', async (state: State) => {
	expectNoRequest(await lastRun(stateOf(state)));
});

Then('one request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 1);
});

Then(/^exactly (one|two) requests? (?:is|are) sent$/, async (state: State, count: string) => {
	expectRequests(await lastRun(stateOf(state)), count === 'one' ? 1 : 2);
});

Then(new RegExp(`^no request is sent for Latitude ${number}$`), async (state: State, latitude: string) => {
	const run = await lastRun(stateOf(state));
	expect(run.items.map((item) => item.Latitude), 'the latitude of the last run').toStrictEqual([latitude]);
	expectNoRequest(run);
});

Then(
	/^(\d+) requests have been sent and (\d+) bodies are stored$/,
	async (state: State, requests: string, bodies: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		for (const run of roa28.runs) {
			outputItems(run);
		}
		const sent = roa28.runs.reduce((total, run) => total + run.requests.length, 0);
		expect(sent, 'requests sent in the scenario').toBe(Number(requests));
		expect((await storedBodies(roa28)).length, 'bodies in the store').toBe(Number(bodies));
	},
);

Then(/^(\d+) bodies are stored$/, async (state: State, bodies: string) => {
	const roa28 = stateOf(state);
	await flush(roa28);
	for (const run of roa28.runs) {
		outputItems(run);
	}
	expect((await storedBodies(roa28)).length, 'bodies in the store').toBe(Number(bodies));
});

Then("no request is sent and the item's source.fromStore is true", async (state: State) => {
	const run = await lastRun(stateOf(state));
	expectNoRequest(run);
	expectFromStore(run);
});

// Then: outcome

Then('the item succeeds', async (state: State) => {
	outputItems(await lastRun(stateOf(state)));
});

Then(/^the item fails with an input error whose message is "([^"]*)"$/, async (state: State, message: string) => {
	expect(expectInputError(await lastRun(stateOf(state))), 'the message').toBe(message);
});

Then(
	new RegExp(`^the item fails with an input error whose message is "([^"]*)" followed by a time no earlier than ${instant}$`),
	async (state: State, prefix: string, earliest: string) => {
		const message = expectInputError(await lastRun(stateOf(state)));
		expect(message.startsWith(prefix), `the message ${message} starts with ${prefix}`).toBe(true);
		const time = message.slice(prefix.length);
		expect(time, 'the time in the message').toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/);
		expect(Date.parse(time), `the time ${time}`).toBeGreaterThanOrEqual(Date.parse(earliest));
	},
);

Then(/^the item fails with the message "([^"]*)"$/, async (state: State, message: string) => {
	expect(failureMessage(await lastRun(stateOf(state))), 'the message').toBe(message);
});

Then(/^the node outputs the body stored at (?:[0-9]{2}:[0-9]{2}) with source\.fromStore true$/, async (state: State) => {
	const run = await lastRun(stateOf(state));
	expect(onlyItem(run).data, 'the data of the item').toStrictEqual(parsedFixture('lf-compact-bergen.json'));
	expectFromStore(run);
});

Then(
	/^the outputs for input items (\d+) and (\d+) both have data with the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	async (state: State, first: string, second: string, file: string) => {
		const items = outputItems(await lastRun(stateOf(state)));
		const expected = parsedFixture(file);
		expect(items[Number(first) - 1]?.data, `the data of output item ${first}`).toStrictEqual(expected);
		expect(items[Number(second) - 1]?.data, `the data of output item ${second}`).toStrictEqual(expected);
	},
);

Then(
	/^the output for input item (\d+) has data with the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	async (state: State, index: string, file: string) => {
		const items = outputItems(await lastRun(stateOf(state)));
		expect(items[Number(index) - 1]?.data, `the data of output item ${index}`).toStrictEqual(parsedFixture(file));
	},
);

Then('the outputs for both input items have data with the content of that body', async (state: State) => {
	const roa28 = stateOf(state);
	const items = outputItems(await lastRun(roa28));
	expect(items.length, 'number of output items').toBe(2);
	for (const [index, item] of items.entries()) {
		expect(item.data, `the data of output item ${index + 1}`).toStrictEqual(roa28.largeBody);
	}
});
