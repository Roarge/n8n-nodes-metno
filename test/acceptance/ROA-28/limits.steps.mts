// Step definitions for test/acceptance/ROA-28/limits.feature (R-CA-12 to R-CA-14, R-ER-13 to R-ER-15).
// See README.md in this directory for what the tests rely on.
//
// The node is found as in ROA-11 and run with a fake execution context of its own here. Its
// workflow static data is kept as JSON text between runs, as n8n saves it. A run that a step
// starts without an answer is held until a later step gives MET's answer or reads the result.
// Every request is answered at once. The clock is vitest's fake clock: it reads the scenario's time
// when a run starts and moves on only while the node waits on a timer. Nothing here reaches the
// network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '([0-9]+(?:\\.[0-9]+)?)';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const storeModule = 'nodes/MetNorwayWeather/store.ts';
const nodeName = 'MET Norway Weather';
const longitude = '5.3221';

// Captured before any timer is faked.
const realSetTimeout = globalThis.setTimeout;
const realSetImmediate = globalThis.setImmediate;

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

// Gives the answer to a request, from its full URL.
type Answerer = (url: URL) => Answer;

// Values as the scenario gives them, keyed by display name. Option values are option names.
type Settings = Record<string, string | number | undefined>;

// One run that a step has asked for and that has not been carried out yet.
interface PlannedRun {
	at: string;
	settings: Settings;
	// One entry per input item: its json and the settings that differ for that item.
	items: Array<{ json: Record<string, unknown>; settings: Settings }>;
	answer?: Answerer;
}

interface Run {
	requests: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
	saveFailure?: unknown;
	settled: boolean;
	inputCount: number;
}

interface Roa28 {
	// The settings of the node that the Given steps set.
	settings: Settings;
	staticData: string;
	globalStaticData: string;
	clock?: string;
	planned?: PlannedRun;
	runs: Run[];
	// The body of the last answer given by size, for scenario 6.
	sizedBody?: Buffer;
	// Set when the scenario has ended, so that a run still under way stops moving the clock.
	stopped?: boolean;
}

interface State {
	roa28?: Roa28;
}

function stateOf(state: State): Roa28 {
	state.roa28 ??= { settings: {}, staticData: '{}', globalStaticData: '{}', runs: [] };
	return state.roa28;
}

// The clock

// The fake clock is used only while a run is under way, so that the timers of the test runner
// itself stay real.
function useFakeClock(at: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
	}
	vi.setSystemTime(new Date(at));
}

After(async (state: State) => {
	if (state.roa28 !== undefined) {
		state.roa28.stopped = true;
	}
	if (vi.isFakeTimers()) {
		vi.useRealTimers();
	}
});

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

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

// A recorded response: the status and headers of its .meta.json, the body gzip-compressed when the
// recorded headers say so, and content-length set to the length of the bytes sent.
function recordedAnswer(recording: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(fixturePath(`${recording}.meta.json`)), 'utf8')) as FixtureMeta;
	const dir = fixturePath(`${recording}.meta.json`).replace(/[^/]+$/, '');
	const bodyFile = readdirSync(repoFile(dir)).find(
		(name) => name.startsWith(`${recording}.`) && name !== `${recording}.meta.json`,
	);
	expect(bodyFile, `the recorded body of ${recording}`).toBeDefined();
	const plain = readFileSync(repoFile(`${dir}${bodyFile as string}`));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// The ordinary answer: status 200, the plain bytes of `body`, Date equal to the clock when the
// request is sent and Expires one minute later.
function ordinaryAnswer(body: Buffer): Answer {
	const now = Date.now();
	return {
		statusCode: 200,
		headers: {
			'content-type': 'application/json',
			date: new Date(now).toUTCString(),
			expires: new Date(now + 60_000).toUTCString(),
			'content-length': String(body.length),
		},
		body,
	};
}

let compactBergen: Buffer | undefined;

const defaultAnswer: Answerer = () => {
	compactBergen ??= fixtureBytes('lf-compact-bergen.json');
	return ordinaryAnswer(compactBergen);
};

const sizedBodies = new Map<number, Buffer>();

// A JSON body of about `size` bytes with no whitespace outside strings: lf-complete-bergen.json
// with entries of its properties.timeseries list added, in turn, while they fit within `size`.
function bodyOfSize(size: number): Buffer {
	const known = sizedBodies.get(size);
	if (known !== undefined) {
		return known;
	}
	const base = parsedFixture('lf-complete-bergen.json') as { properties: { timeseries: unknown[] } };
	const source = base.properties.timeseries.map((entry) => JSON.stringify(entry));
	const parts: string[] = [...source];
	let length = JSON.stringify(base).length;
	let added = true;
	while (added) {
		added = false;
		for (const part of source) {
			if (length + part.length + 1 <= size) {
				parts.push(part);
				length += part.length + 1;
				added = true;
			}
		}
	}
	const result = { ...base, properties: { ...base.properties, timeseries: parts.map((part) => JSON.parse(part) as unknown) } };
	const body = Buffer.from(JSON.stringify(result), 'utf8');
	expect(Math.abs(body.length - size), `the body made for ${size} bytes is within 1000 bytes of it`).toBeLessThanOrEqual(1000);
	sizedBodies.set(size, body);
	return body;
}

function sizedAnswer(roa28: Roa28, size: number): Answerer {
	const body = bodyOfSize(size);
	roa28.sizedBody = body;
	return () => ordinaryAnswer(body);
}

function statusAnswer(status: number, contentType: string, text: string): Answerer {
	return () => {
		const body = Buffer.from(text, 'utf8');
		return {
			statusCode: status,
			headers: { 'content-type': contentType, 'content-length': String(body.length) },
			body,
		};
	};
}

// Parameters of the node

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

	shownNamed(displayName: string): NodeProperty[] {
		return this.properties.filter((property) => property.displayName === displayName && this.isShown(property));
	}

	setByDisplayName(displayName: string, given: string | number): void {
		const shown = this.shownNamed(displayName);
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const text = String(given);
			expect(Array.isArray(property.options), `parameter ${displayName} has options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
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

const settingOrder = ['Resource', 'Operation', 'Detail', 'Latitude', 'Longitude', 'Altitude', 'Output', 'Alert ID or URL'];

function parametersFor(properties: NodeProperty[], settings: Settings): NodeParameters {
	const parameters = new NodeParameters(properties);
	for (const displayName of settingOrder) {
		const given = settings[displayName];
		if (given === undefined) {
			continue;
		}
		// Output is set only where the node shows it (ROA-32).
		if (displayName === 'Output' && parameters.shownNamed('Output').length === 0) {
			continue;
		}
		parameters.setByDisplayName(displayName, given);
	}
	return parameters;
}

// Settings

function forecastSettings(detail: 'Compact' | 'Complete'): Settings {
	return { Resource: 'Forecast', Operation: 'Get', Detail: detail, Longitude: longitude, Output: 'Raw' };
}

function alertSettings(id: string): Settings {
	return { Resource: 'Weather Alert', Operation: 'Get', 'Alert ID or URL': id };
}

function oneItem(): PlannedRun['items'] {
	return [{ json: {}, settings: {} }];
}

// Latitudes from `first` to `last` in steps of `step`, written with the decimals of the step.
function latitudeRange(count: number, first: string, last: string, step: string): string[] {
	const decimals = (step.split('.')[1] ?? '').length;
	const scale = 10 ** decimals;
	const start = Math.round(Number(first) * scale);
	const stride = Math.round(Number(step) * scale);
	const values: string[] = [];
	for (let k = 0; k < count; k++) {
		values.push(((start + k * stride) / scale).toFixed(decimals));
	}
	expect(values.at(-1), `the last of ${count} latitudes`).toBe(Number(last).toFixed(decimals));
	return values;
}

function rangeItems(count: number, first: string, last: string, step: string): PlannedRun['items'] {
	return latitudeRange(count, first, last, step).map((latitude) => ({
		json: { latitude: Number(latitude) },
		settings: { Latitude: latitude },
	}));
}

// Running the node

function plan(roa28: Roa28, at: string, settings: Settings, items: PlannedRun['items'], answer?: Answerer): void {
	expect(roa28.planned, 'an earlier run has not been carried out').toBeUndefined();
	roa28.planned = { at, settings, items, answer };
}

async function turns(count: number): Promise<void> {
	for (let k = 0; k < count; k++) {
		await new Promise<void>((resolve) => realSetImmediate(resolve));
	}
}

// Carries out the planned run, if any.
async function flush(roa28: Roa28): Promise<void> {
	const planned = roa28.planned;
	if (planned === undefined) {
		return;
	}
	roa28.planned = undefined;
	roa28.clock = planned.at;
	const answerer = planned.answer ?? defaultAnswer;

	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = node.instance.description.properties as NodeProperty[];
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const itemParameters = planned.items.map((item) =>
		parametersFor(properties, { ...planned.settings, ...item.settings }),
	);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-28-met-norway-weather',
		name: nodeName,
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (itemParameters[0] as NodeParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};

	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(roa28.staticData) as Record<string, unknown>,
		global: JSON.parse(roa28.globalStaticData) as Record<string, unknown>,
	};

	const run: Run = { requests: [], settled: false, inputCount: planned.items.length };
	roa28.runs.push(run);

	const send = async (options: unknown): Promise<unknown> => {
		const sent = { ...((options ?? {}) as Record<string, unknown>) };
		if (sent.headers !== null && typeof sent.headers === 'object') {
			sent.headers = { ...(sent.headers as Record<string, unknown>) };
		}
		run.requests.push(sent);
		const answer = answerer(requestUrl(sent));
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const context = {
		getInputData: () => planned.items.map((item) => ({ json: { ...item.json } })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			const parameters = itemParameters[itemIndex];
			if (parameters === undefined) {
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

	useFakeClock(planned.at);
	const done = (async () => {
		try {
			run.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		} catch (failure) {
			run.failure = failure;
		}
		try {
			roa28.staticData = JSON.stringify(staticData.node ?? {});
			roa28.globalStaticData = JSON.stringify(staticData.global ?? {});
		} catch (failure) {
			run.saveFailure = failure;
		}
		run.settled = true;
	})();

	// The clock moves on, in steps of 20 ms with real event-loop turns between, only while the node
	// has a timer that waits.
	const start = Date.now();

	while (!run.settled) {
		await turns(2);
		if (roa28.stopped === true) {
			return;
		}
		if (run.settled) {
			break;
		}
		if (vi.getTimerCount() > 0) {
			await vi.advanceTimersByTimeAsync(20);
		} else {
			await new Promise<void>((resolve) => realSetTimeout(resolve, 1));
		}
		expect(Date.now() - start, 'time on the clock the run has taken, in ms').toBeLessThan(120_000);
	}
	await done;
	vi.useRealTimers();
	expect(run.saveFailure, 'the static data of the node could not be saved as JSON').toBeUndefined();
}

async function lastRun(state: State): Promise<Run> {
	const roa28 = stateOf(state);
	await flush(roa28);
	const run = roa28.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

function failureText(run: Run): string {
	const failure = run.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.message ?? failure)}`;
}

function expectSucceeded(run: Run): void {
	expect(run.failure, `the node failed${failureText(run)}`).toBeUndefined();
}

// Requests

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

function expectRequestCount(run: Run, count: number): void {
	expect(
		run.requests.map((options) => String(options.url)),
		'the requests sent in the last run',
	).toHaveLength(count);
}

// Output

function outputItems(run: Run): Array<Record<string, unknown>> {
	expectSucceeded(run);
	expect(Array.isArray(run.output), 'execute returns an array of outputs').toBe(true);
	const items = (run.output as unknown[])[0];
	expect(Array.isArray(items), 'the first output is an array of items').toBe(true);
	return (items as Array<{ json?: unknown }>).map((item) => {
		expect(item !== null && typeof item === 'object', 'the output item is an object').toBe(true);
		expect(item.json !== null && typeof item.json === 'object', 'the output item has json').toBe(true);
		return item.json as Record<string, unknown>;
	});
}

function onlyItem(run: Run): Record<string, unknown> {
	const items = outputItems(run);
	expect(items.length, 'number of output items').toBe(1);
	return items[0] as Record<string, unknown>;
}

// The output item of input item `position` (from 1): the items in input order, one per input item.
function itemFor(run: Run, position: number): Record<string, unknown> {
	const items = outputItems(run);
	expect(items.length, 'number of output items, one per input item').toBe(run.inputCount);
	return items[position - 1] as Record<string, unknown>;
}

function expectFromStore(run: Run): void {
	const source = onlyItem(run).source as Record<string, unknown> | undefined;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	expect((source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(true);
}

function expectInputError(run: Run): string {
	expect(run.failure, 'the node fails').toBeDefined();
	const failure = run.failure as Error;
	expect(failure instanceof NodeOperationError, `the error is a NodeOperationError${failureText(run)}`).toBe(true);
	expect(failure instanceof NodeApiError, 'the error is not a NodeApiError').toBe(false);
	return String(failure.message);
}

// The store

interface StoredEntry {
	url?: unknown;
	body?: unknown;
	nextAllowedAt?: unknown;
}

async function storedBodies(roa28: Roa28): Promise<StoredEntry[]> {
	const store = (await import(/* @vite-ignore */ pathToFileURL(repoFile(storeModule)).href)) as {
		storedEntries?: unknown;
	};
	expect(typeof store.storedEntries, `${storeModule} exports a function storedEntries`).toBe('function');
	const entries = (store.storedEntries as (staticData: unknown) => unknown)(JSON.parse(roa28.staticData));
	expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
	return (entries as StoredEntry[]).filter(
		(entry) => entry !== null && typeof entry === 'object' && entry.body !== undefined && entry.body !== null,
	);
}

function asInstant(value: unknown): number {
	return typeof value === 'number' ? value : Date.parse(String(value));
}

// Given

Given(new RegExp(`^a Forecast node with Latitude ${number} and an empty store$`), (state: State, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = { ...forecastSettings('Compact'), Latitude: latitude };
	roa28.staticData = '{}';
});

Given(new RegExp(`^a Forecast node with Latitude ${number}$`), (state: State, latitude: string) => {
	const roa28 = stateOf(state);
	roa28.settings = { ...forecastSettings('Compact'), Latitude: latitude };
	roa28.staticData = '{}';
});

Given(/^a (?:Forecast|MET Norway Weather) node with an empty store$/, (state: State) => {
	const roa28 = stateOf(state);
	roa28.settings = forecastSettings('Compact');
	roa28.staticData = '{}';
});

Given(
	'a MET Norway Weather node with Resource "Forecast", Operation "Get", Detail "Complete", Raw output and an empty store',
	(state: State) => {
		const roa28 = stateOf(state);
		roa28.settings = forecastSettings('Complete');
		roa28.staticData = '{}';
	},
);

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	const roa28 = stateOf(state);
	roa28.clock = at;
	useFakeClock(at);
});

Given(
	new RegExp(`^the node stored a body for that URL at ${instant}, with next allowed time ${instant}$`),
	async (state: State, at: string, nextAllowed: string) => {
		const roa28 = stateOf(state);
		plan(roa28, at, roa28.settings, oneItem());
		const run = await lastRun(state);
		expectRequestCount(run, 1);
		expectSucceeded(run);
		const bodies = await storedBodies(roa28);
		expect(bodies.length, 'number of stored bodies').toBe(1);
		expect(new Date(asInstant((bodies[0] as StoredEntry).nextAllowedAt)).toISOString(), 'the next allowed time').toBe(
			new Date(nextAllowed).toISOString(),
		);
	},
);

// When: runs of the node set up by the Given steps

function clockOf(roa28: Roa28): string {
	expect(roa28.clock, 'the scenario has not set the clock').toBeDefined();
	return roa28.clock as string;
}

When(new RegExp(`^the node runs and MET answers with a body of ([0-9]+) bytes$`), async (state: State, size: string) => {
	const roa28 = stateOf(state);
	await flush(roa28);
	plan(roa28, clockOf(roa28), roa28.settings, oneItem(), sizedAnswer(roa28, Number(size)));
	await flush(roa28);
});

When(
	/^the node runs and MET answers status ([0-9]{3}) with Content-Type "([^"]*)" and body "([^"]*)"$/,
	async (state: State, status: string, contentType: string, text: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		plan(roa28, clockOf(roa28), roa28.settings, oneItem(), statusAnswer(Number(status), contentType, text));
		await flush(roa28);
	},
);

When(
	/^the node runs and MET answers status ([0-9]{3}) with Content-Type "([^"]*)", body "([^"]*)" and no Retry-After header$/,
	async (state: State, status: string, contentType: string, text: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		plan(roa28, clockOf(roa28), roa28.settings, oneItem(), statusAnswer(Number(status), contentType, text));
		await flush(roa28);
	},
);

When(new RegExp(`^the node runs again at ${instant}$`), async (state: State, at: string) => {
	const roa28 = stateOf(state);
	await flush(roa28);
	plan(roa28, at, roa28.settings, oneItem());
});

// When: runs with a Latitude of their own

async function planForecast(state: State, at: string, latitude: string, answer?: Answerer): Promise<void> {
	const roa28 = stateOf(state);
	await flush(roa28);
	roa28.settings = { ...forecastSettings('Compact'), Latitude: latitude };
	plan(roa28, at, roa28.settings, oneItem(), answer);
}

When(
	new RegExp(`^(?:it|the node) runs at ${instant}(?: as a Forecast node)? with Latitude ${number}$`),
	async (state: State, at: string, latitude: string) => {
		await planForecast(state, at, latitude);
	},
);

When(
	new RegExp(`^the node runs at ${instant} with Latitude ${number}, for which nothing is stored$`),
	async (state: State, at: string, latitude: string) => {
		await planForecast(state, at, latitude);
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a body of ([0-9]+) bytes$`),
	async (state: State, at: string, latitude: string, size: string) => {
		await planForecast(state, at, latitude, sizedAnswer(stateOf(state), Number(size)));
		await flush(stateOf(state));
	},
);

When(
	new RegExp(
		`^it runs at ${instant}(?: as a Forecast node)? with ([0-9]+) input items, Latitude ${number} to ${number} in steps of ${number}$`,
	),
	async (state: State, at: string, count: string, first: string, last: string, step: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		roa28.settings = forecastSettings('Compact');
		plan(roa28, at, roa28.settings, rangeItems(Number(count), first, last, step));
	},
);

const alertIds = new WeakMap<object, string>();

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the id "([^"]+)"$`),
	async (state: State, at: string, id: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		alertIds.set(roa28, id);
		plan(roa28, at, alertSettings(id), oneItem());
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the same id$`),
	async (state: State, at: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		const id = alertIds.get(roa28);
		expect(id, 'an earlier step named the alert id').toBeDefined();
		plan(roa28, at, alertSettings(id as string), oneItem());
	},
);

When(/^MET answers with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	const roa28 = stateOf(state);
	expect(roa28.planned, 'a run waits for its answer').toBeDefined();
	(roa28.planned as PlannedRun).answer = () => recordedAnswer(recording);
	await flush(roa28);
});

When(/^MET answers with a body of ([0-9]+) bytes$/, async (state: State, size: string) => {
	const roa28 = stateOf(state);
	expect(roa28.planned, 'a run waits for its answer').toBeDefined();
	(roa28.planned as PlannedRun).answer = sizedAnswer(roa28, Number(size));
	await flush(roa28);
});

// Criterion 6

When('it runs once with these input items:', async (state: State, table: { raw?: () => string[][]; data?: string[][] } | string[][]) => {
	const roa28 = stateOf(state);
	await flush(roa28);
	const rows = Array.isArray(table) ? table : typeof table.raw === 'function' ? table.raw() : (table.data ?? []);
	const [header, ...body] = rows as string[][];
	expect(header, 'the table has a header row').toStrictEqual(['latitude', 'longitude', 'altitude']);
	const items = body.map((row) => {
		const [latitude, itemLongitude, altitude] = row.map((cell) => cell.trim());
		const json: Record<string, unknown> = { latitude: Number(latitude), longitude: Number(itemLongitude) };
		const settings: Settings = { Latitude: latitude, Longitude: itemLongitude };
		if (altitude !== undefined && altitude !== '') {
			json.altitude = Number(altitude);
			settings.Altitude = altitude;
		}
		return { json, settings };
	});
	plan(roa28, clockOf(roa28), roa28.settings, items);
});

When(
	/^MET answers the Bergen request with the recorded response ([a-z0-9-]+) and the Tokyo request with the recorded response ([a-z0-9-]+)$/,
	async (state: State, bergen: string, tokyo: string) => {
		const roa28 = stateOf(state);
		expect(roa28.planned, 'a run waits for its answers').toBeDefined();
		(roa28.planned as PlannedRun).answer = (url: URL) => {
			const lat = url.searchParams.get('lat');
			if (lat === '60.3913') {
				return recordedAnswer(bergen);
			}
			if (lat === '35.6762') {
				return recordedAnswer(tokyo);
			}
			throw new Error(`No answer for a request to ${url.href}`);
		};
		await flush(roa28);
	},
);

When(
	new RegExp(`^it runs once with two input items, both with Latitude ${number}$`),
	async (state: State, latitude: string) => {
		const roa28 = stateOf(state);
		await flush(roa28);
		const item = { json: { latitude: Number(latitude) }, settings: { Latitude: latitude } };
		plan(roa28, clockOf(roa28), roa28.settings, [item, { ...item, json: { ...item.json } }]);
	},
);

// Then: requests

Then('no request is sent', async (state: State) => {
	expectRequestCount(await lastRun(state), 0);
});

Then(new RegExp(`^no request is sent for Latitude ${number}$`), async (state: State, latitude: string) => {
	expect(stateOf(state).settings.Latitude, 'the Latitude of the last run').toBe(latitude);
	expectRequestCount(await lastRun(state), 0);
});

Then('one request is sent', async (state: State) => {
	expectRequestCount(await lastRun(state), 1);
});

Then('exactly one request is sent', async (state: State) => {
	expectRequestCount(await lastRun(state), 1);
});

Then('exactly two requests are sent', async (state: State) => {
	expectRequestCount(await lastRun(state), 2);
});

Then(
	/^([0-9]+) requests have been sent and ([0-9]+) bodies are stored$/,
	async (state: State, requests: string, bodies: string) => {
		await lastRun(state);
		const roa28 = stateOf(state);
		const total = roa28.runs.reduce((sum, run) => sum + run.requests.length, 0);
		expect(total, 'requests sent in this scenario').toBe(Number(requests));
		expect((await storedBodies(roa28)).length, 'number of stored bodies').toBe(Number(bodies));
	},
);

Then(/^([0-9]+) bodies are stored$/, async (state: State, bodies: string) => {
	await lastRun(state);
	expect((await storedBodies(stateOf(state))).length, 'number of stored bodies').toBe(Number(bodies));
});

// Then: results

Then('the item succeeds', async (state: State) => {
	onlyItem(await lastRun(state));
});

Then("no request is sent and the item's source.fromStore is true", async (state: State) => {
	const run = await lastRun(state);
	expectRequestCount(run, 0);
	expectFromStore(run);
});

Then(/^the item fails with an input error whose message is "([^"]*)"$/, async (state: State, message: string) => {
	expect(expectInputError(await lastRun(state)), 'the message').toBe(message);
});

Then(
	new RegExp(`^the item fails with an input error whose message is "([^"]*)" followed by a time no earlier than ${instant}$`),
	async (state: State, prefix: string, earliest: string) => {
		const message = expectInputError(await lastRun(state));
		expect(message.startsWith(prefix), `the message ${message} starts with ${prefix}`).toBe(true);
		const time = message.slice(prefix.length);
		expect(time, 'the time in the message').toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/);
		expect(Date.parse(time), `the time ${time} is no earlier than ${earliest}`).toBeGreaterThanOrEqual(Date.parse(earliest));
	},
);

Then(/^the item fails with the message "([^"]*)"$/, async (state: State, message: string) => {
	const run = await lastRun(state);
	expect(run.failure, 'the node fails').toBeDefined();
	expect(String((run.failure as Error).message), 'the message').toBe(message);
});

Then(/^the node outputs the body stored at [0-9]{2}:[0-9]{2} with source\.fromStore true$/, async (state: State) => {
	const run = await lastRun(state);
	expect(onlyItem(run).data, 'the data of the item').toStrictEqual(parsedFixture('lf-compact-bergen.json'));
	expectFromStore(run);
});

Then(
	/^the outputs for input items ([0-9]+) and ([0-9]+) both have data with the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	async (state: State, first: string, second: string, file: string) => {
		const run = await lastRun(state);
		expect(itemFor(run, Number(first)).data, `the data for input item ${first}`).toStrictEqual(parsedFixture(file));
		expect(itemFor(run, Number(second)).data, `the data for input item ${second}`).toStrictEqual(parsedFixture(file));
	},
);

Then(
	/^the output for input item ([0-9]+) has data with the same content as (?:test\/fixtures\/[a-z]+\/)?([a-z0-9-]+\.json)$/,
	async (state: State, position: string, file: string) => {
		const run = await lastRun(state);
		expect(itemFor(run, Number(position)).data, `the data for input item ${position}`).toStrictEqual(parsedFixture(file));
	},
);

Then('the outputs for both input items have data with the content of that body', async (state: State) => {
	const run = await lastRun(state);
	const body = stateOf(state).sizedBody;
	expect(body, 'a body was given by size').toBeDefined();
	const expected = JSON.parse((body as Buffer).toString('utf8')) as unknown;
	expect(itemFor(run, 1).data, 'the data for input item 1').toStrictEqual(expected);
	expect(itemFor(run, 2).data, 'the data for input item 2').toStrictEqual(expected);
});
