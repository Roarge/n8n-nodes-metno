// Test support for the ROA-85 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A session runs the MET Norway Weather node with a fake execution
// context and keeps its workflow static data as JSON text between runs, as n8n saves it. During a
// run, Date and the timers are vitest's fakes, and the fake clock moves on whenever the node waits
// for a timer, so the spacing of requests costs no real time. Between runs the timers are real.
// The store is read with storedEntries from nodes/MetNorwayWeather/store.ts, as in ROA-25 and
// ROA-28. Nothing here reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const storeModule = 'nodes/MetNorwayWeather/store.ts';
const nodeName = 'MET Norway Weather';
const forecastLongitude = '5.3221';
// The Last-Modified of every ordinary answer.
export const lastModified = 'Thu, 03 Dec 2026 10:50:00 GMT';
// Fake time a run may take, and real time the loop that drives it may take.
const fakeRunLimitMs = 10 * 60_000;
const realRunLimitMs = 50_000;
/** Real time the slowest scenario may take. */
export const scenarioTimeoutMs = 60_000;

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Responder = (url: URL) => Answer;

/** Values as the scenario gives them, keyed by display name. Option values are option names. */
export type Settings = Record<string, string>;

export interface SentRequest {
	url: URL;
	options: Record<string, unknown>;
}

export interface Run {
	items: Settings[];
	requests: SentRequest[];
	settled: boolean;
	output?: unknown;
	failure?: unknown;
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

/** The status and headers of X.meta.json, the body gzip-compressed, content-length its length. */
export function recordedAnswer(recording: string): Responder {
	const meta = JSON.parse(fixtureBytes(`${recording}.meta.json`).toString('utf8')) as FixtureMeta;
	const headers: Record<string, string> = { ...meta.response.headers, 'content-encoding': 'gzip' };
	const body = gzipSync(fixtureBytes(meta.body_file));
	headers['content-length'] = String(body.length);
	return () => ({ statusCode: meta.response.status, headers: { ...headers }, body });
}

// Status 200, Content-Type JSON, Date the clock at the request, Expires one minute later and the
// Last-Modified of the issue. The body is sent uncompressed.
function jsonAnswer(plain: Buffer): Answer {
	const now = Date.now();
	return {
		statusCode: 200,
		headers: {
			'content-type': 'application/json',
			date: new Date(now).toUTCString(),
			expires: new Date(now + 60_000).toUTCString(),
			'last-modified': lastModified,
			'content-length': String(plain.length),
		},
		body: plain,
	};
}

/** The ordinary answer: the body of lf-compact-bergen.json with the headers of the issue. */
export const ordinaryAnswer: Responder = () => jsonAnswer(fixtureBytes('lf-compact-bergen.json'));

/** The 304 of the issue: Date the clock, Expires one minute later, content-length 0, no body. */
export const notModifiedAnswer: Responder = () => {
	const now = Date.now();
	return {
		statusCode: 304,
		headers: {
			date: new Date(now).toUTCString(),
			expires: new Date(now + 60_000).toUTCString(),
			'content-length': '0',
		},
		body: Buffer.alloc(0),
	};
};

const largeBodies = new Map<number, Buffer>();

/**
 * A valid JSON body of about `size` bytes, with no white space outside strings: lf-complete-bergen.json
 * with its properties.timeseries list repeated until it reaches that size.
 */
export function bodyOfSize(size: number): Buffer {
	const known = largeBodies.get(size);
	if (known !== undefined) {
		return known;
	}
	const base = JSON.parse(fixtureBytes('lf-complete-bergen.json').toString('utf8')) as {
		properties: { timeseries: unknown[] };
	};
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

/** The ordinary answer with a body of about `size` bytes in place of lf-compact-bergen.json. */
export function largeAnswer(size: number): Responder {
	const bytes = bodyOfSize(size);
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

const settingOrder = ['Resource', 'Operation', 'Detail', 'Latitude', 'Longitude', 'Altitude', 'Output', 'Alert ID or URL'];

/** A Forecast node: Get, Compact, the latitude given, Longitude 5.3221, no Altitude, Output Raw. */
export function forecastSettings(latitude: string): Settings {
	return {
		Resource: 'Forecast',
		Operation: 'Get',
		Detail: 'Compact',
		Latitude: latitude,
		Longitude: forecastLongitude,
		Output: 'Raw',
	};
}

/** Resource Weather Alert, Operation Get and the alert id. */
export function alertSettings(id: string): Settings {
	return { Resource: 'Weather Alert', Operation: 'Get', 'Alert ID or URL': id };
}

/** The latitudes first, first + step, ... up to last, written with the decimals of step. */
export function latitudes(count: number, first: string, last: string, step: string): string[] {
	const decimals = (step.split('.')[1] ?? '').length;
	const scale = 10 ** decimals;
	const from = Math.round(Number(first) * scale);
	const to = Math.round(Number(last) * scale);
	const by = Math.round(Number(step) * scale);
	const list: string[] = [];
	for (let value = from; value <= to; value += by) {
		list.push((value / scale).toFixed(decimals));
	}
	expect(list.length, `latitudes from ${first} to ${last} in steps of ${step}`).toBe(count);
	return list;
}

/** Forecast settings for each latitude of `latitudes`. */
export function forecastItems(count: number, first: string, last: string, step: string): Settings[] {
	return latitudes(count, first, last, step).map((latitude) => forecastSettings(latitude));
}

// Static data written by the test

/** The normalised URL of the Forecast Compact entry of a latitude, with Longitude 5.3221. */
export function forecastUrl(latitude: string): string {
	return `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${latitude}&lon=${forecastLongitude}`;
}

/** The table of criterion 3, in its order, which is not the order of receipt. */
export const preLimitsTable: Array<{ latitude: string; receivedAt: string }> = [
	{ latitude: '60.02', receivedAt: '2026-12-03T12:01:00Z' },
	{ latitude: '60.01', receivedAt: '2026-12-03T12:00:00Z' },
	{ latitude: '60.03', receivedAt: '2026-12-03T12:02:00Z' },
];

/**
 * The static data of a node as it stored entries before ROA-28 added the limits: one key,
 * responses, mapping the URL of each entry to the entry, in the order given. Each entry holds a
 * body of `bodySize` bytes as parsed JSON and neither bodyBytes nor usedAt.
 */
export function preLimitsStaticData(rows: Array<{ latitude: string; receivedAt: string }>, bodySize: number): string {
	const body = JSON.parse(bodyOfSize(bodySize).toString('utf8')) as unknown;
	const responses: Record<string, unknown> = {};
	for (const row of rows) {
		const url = forecastUrl(row.latitude);
		const receivedAt = Date.parse(row.receivedAt);
		expect(Number.isNaN(receivedAt), `the receipt time ${row.receivedAt}`).toBe(false);
		responses[url] = {
			url,
			body,
			status: 200,
			lastModified: null,
			expires: null,
			date: null,
			fetchedAt: receivedAt,
			receivedAt,
			revalidatedAt: null,
			nextAllowedAt: receivedAt + 30 * 60_000,
		};
	}
	return JSON.stringify({ responses });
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

function realTurn(): Promise<void> {
	return new Promise((resolve) => {
		setImmediate(resolve);
	});
}

/** One MET Norway Weather node whose static data is kept from one run to the next. */
export class WeatherSession {
	/** The node's static data, as JSON text. */
	staticData = '{}';
	runs: Run[] = [];

	/** Runs the node once at `at` with one input item for each settings, MET answering with `responder`. */
	async run(items: Settings[], at: string, responder: Responder = ordinaryAnswer): Promise<Run> {
		const node = await loadWeatherNode();
		const credential = await loadWeatherCredential();
		const properties = node.instance.description.properties;
		expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
		expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
		const parameters = items.map((settings) => {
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
			id: 'roa-85-met-norway-weather',
			name: nodeName,
			type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
			typeVersion,
			position: [0, 0] as [number, number],
			parameters: (parameters[0] as NodeParameters).all() as INode['parameters'],
			credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
		};

		const staticData: Record<string, Record<string, unknown>> = {
			node: JSON.parse(this.staticData) as Record<string, unknown>,
			global: {},
		};
		const run: Run = { items, requests: [], settled: false };

		const send = async (options: unknown): Promise<unknown> => {
			const given = (options ?? {}) as Record<string, unknown>;
			const copy = { ...given };
			if (given.headers !== null && typeof given.headers === 'object') {
				copy.headers = { ...(given.headers as Record<string, unknown>) };
			}
			const url = requestUrl(copy);
			run.requests.push({ url, options: copy });
			const answer = responder(url);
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
			getInputData: () => items.map(() => ({ json: {} })),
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

		this.runs.push(run);
		vi.useFakeTimers({
			toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
		});
		try {
			vi.setSystemTime(new Date(at));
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
		this.staticData = JSON.stringify(staticData.node ?? {});
		return run;
	}

	/** The run before, which must exist. */
	last(): Run {
		const run = this.runs.at(-1);
		expect(run, 'the node has not run').toBeDefined();
		return run as Run;
	}

	/** The number of requests sent in all runs of the session. */
	requestsSent(): number {
		return this.runs.reduce((total, run) => total + run.requests.length, 0);
	}

	/** The entries of the store whose body is neither undefined nor null. */
	async storedBodies(): Promise<Array<Record<string, unknown>>> {
		const store = (await import(/* @vite-ignore */ pathToFileURL(repoFile(storeModule)).href)) as {
			storedEntries?: unknown;
		};
		expect(typeof store.storedEntries, `${storeModule} exports a function storedEntries`).toBe('function');
		const entries = (store.storedEntries as (staticData: unknown) => unknown)(JSON.parse(this.staticData));
		expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
		return (entries as Array<Record<string, unknown> | null>).filter(
			(entry): entry is Record<string, unknown> =>
				entry !== null && typeof entry === 'object' && entry.body !== undefined && entry.body !== null,
		);
	}
}

// Reading the outcome

function failureText(run: Run): string {
	const failure = run.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.message ?? failure)}`;
}

/** The json of each output item. The run must have resolved with one item per input item. */
export function outputItems(run: Run): Array<Record<string, unknown>> {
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

/** Every run of the session resolved with one item per input item. */
export function expectAllSucceeded(session: WeatherSession): void {
	for (const run of session.runs) {
		outputItems(run);
	}
}

/** The one item of the run has source.fromStore true. */
export function expectFromStore(run: Run): void {
	const items = outputItems(run);
	expect(items.length, 'number of output items').toBe(1);
	const source = (items[0] as Record<string, unknown>).source;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	expect((source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(true);
}

/** The run sent exactly `count` requests. */
export function expectRequests(run: Run, count: number): void {
	expect(
		run.requests.map((request) => request.url.href),
		'the requests sent in the run',
	).toHaveLength(count);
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

/** The run sent exactly one request, with exactly one If-Modified-Since header of the value given. */
export function expectIfModifiedSince(run: Run, value: string): void {
	expectRequests(run, 1);
	const request = run.requests[0] as SentRequest;
	expect(headerValues(request.options, 'If-Modified-Since'), 'the If-Modified-Since headers of the request').toStrictEqual([
		value,
	]);
}

/** The run failed with a NodeOperationError, not a NodeApiError, whose message is exactly `message`. */
export function expectInputError(run: Run, message: string): void {
	expect(run.settled, 'the run ended').toBe(true);
	expect(run.failure, 'the run failed').toBeDefined();
	const given = (run.failure as { message?: unknown }).message;
	expect(run.failure instanceof NodeOperationError, `the error is a NodeOperationError: ${String(given)}`).toBe(true);
	expect(run.failure instanceof NodeApiError, `the error is not a NodeApiError: ${String(given)}`).toBe(false);
	expect(given, 'the message').toBe(message);
}
