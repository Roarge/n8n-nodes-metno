// Test support for the ROA-87 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A session runs one MET Norway Weather node with a fake execution
// context and keeps its workflow static data as JSON text between runs, failed or not, as n8n
// saves it. During a run, Date and the timers are vitest's fakes, starting at the clock of the
// scenario, and the fake clock moves on whenever the node waits for a timer. Between runs the
// timers are real. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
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
const nodeName = 'MET Norway Weather';
// Fake time a run may take, and real time the loop that drives it may take.
const fakeRunLimitMs = 10 * 60_000;
const realRunLimitMs = 20_000;
/** Real time a scenario may take. */
export const scenarioTimeoutMs = 60_000;

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

/** Gives MET's answer to a request, called when the request is sent. */
export type Responder = () => Answer;

export interface SentRequest {
	url: URL;
	options: Record<string, unknown>;
}

export interface Run {
	requests: SentRequest[];
	settled: boolean;
	output?: unknown;
	failure?: unknown;
}

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
	body_file: string;
}

/**
 * A recorded response, given by its path such as test/fixtures/locationforecast/lf-compact-bergen.json:
 * the status and headers of its .meta.json, the body gzip-compressed (content-encoding gzip, as
 * recorded) and content-length the compressed length.
 */
export function recordedAnswer(path: string): Responder {
	expect(path.endsWith('.json'), `the recorded response ${path} is a .json file`).toBe(true);
	const metaPath = path.replace(/\.json$/, '.meta.json');
	const meta = JSON.parse(readFileSync(repoFile(metaPath), 'utf8')) as FixtureMeta;
	const folder = path.slice(0, path.lastIndexOf('/') + 1);
	const body = gzipSync(readFileSync(repoFile(`${folder}${meta.body_file}`)));
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	headers['content-encoding'] = 'gzip';
	headers['content-length'] = String(body.length);
	return () => ({ statusCode: meta.response.status, headers: { ...headers }, body: Buffer.from(body) });
}

/** The 204 of the issue: status 204, content-length 0 and no other header, an empty body. */
export const noContentAnswer: Responder = () => ({
	statusCode: 204,
	headers: { 'content-length': '0' },
	body: Buffer.alloc(0),
});

/** The 304 of the issue: Date the clock, Expires 30 minutes later, content-length 0, an empty body. */
export const notModifiedAnswer: Responder = () => {
	const now = Date.now();
	return {
		statusCode: 304,
		headers: {
			date: new Date(now).toUTCString(),
			expires: new Date(now + 30 * 60_000).toUTCString(),
			'content-length': '0',
		},
		body: Buffer.alloc(0),
	};
};

// The node of a scenario

export type NodeKind = 'Forecast' | 'Weather Alert';

interface NodeSetting {
	displayName: string;
	value: string;
	/** An option given by its value, not its name. */
	byValue?: boolean;
}

interface NodeShape {
	settings: NodeSetting[];
	path: string;
	query: Record<string, string>;
}

const shapes: Record<NodeKind, NodeShape> = {
	Forecast: {
		settings: [
			{ displayName: 'Resource', value: 'Forecast' },
			{ displayName: 'Operation', value: 'Get' },
			{ displayName: 'Detail', value: 'Compact' },
			{ displayName: 'Latitude', value: '60.3913' },
			{ displayName: 'Longitude', value: '5.3221' },
			{ displayName: 'Altitude', value: '12' },
			{ displayName: 'Output', value: 'Simplified' },
		],
		path: '/weatherapi/locationforecast/2.0/compact',
		query: { lat: '60.3913', lon: '5.3221', altitude: '12' },
	},
	'Weather Alert': {
		settings: [
			{ displayName: 'Resource', value: 'Weather Alert' },
			{ displayName: 'Operation', value: 'Get Many' },
			{ displayName: 'Language', value: 'no', byValue: true },
			{ displayName: 'Output', value: 'Simplified' },
		],
		path: '/weatherapi/metalerts/2.0/current.json',
		query: { lang: 'no' },
	},
};

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of the input item, keyed by parameter name, as n8n holds them.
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

	// Sets a parameter given by display name. An option is the one with that name, or with that
	// value when the setting says so. A text field gets the text and any other field a number.
	set(setting: NodeSetting): void {
		const shown = this.properties.filter(
			(property) => property.displayName === setting.displayName && this.isShown(property),
		);
		expect(shown.length, `parameters named ${setting.displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			const option = optionsOf(property).find((candidate) =>
				setting.byValue === true ? candidate.value === setting.value : candidate.name === setting.value,
			);
			expect(option, `parameter ${setting.displayName} offers the option ${setting.value}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else if (property.type === 'string') {
			this.values[name] = setting.value;
		} else {
			this.values[name] = Number(setting.value);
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

/** One MET Norway Weather node of the scenario, whose static data is kept from one run to the next. */
export class WeatherSession {
	/** The node's static data, as JSON text. */
	staticData = '{}';
	runs: Run[] = [];

	constructor(readonly kind: NodeKind) {}

	/** Runs the node once at `at` with one input item, MET answering each request with `responder`. */
	async run(at: string, responder: Responder): Promise<Run> {
		const shape = shapes[this.kind];
		const node = await loadWeatherNode();
		const credential = await loadWeatherCredential();
		const properties = node.instance.description.properties;
		expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
		expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
		const parameters = new NodeParameters(properties as NodeProperty[]);
		for (const setting of shape.settings) {
			parameters.set(setting);
		}

		const version = node.instance.description.version;
		const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
		const inode: INode = {
			id: 'roa-87-met-norway-weather',
			name: nodeName,
			type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
			typeVersion,
			position: [0, 0] as [number, number],
			parameters: parameters.all() as INode['parameters'],
			credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
		};

		const staticData: Record<string, Record<string, unknown>> = {
			node: JSON.parse(this.staticData) as Record<string, unknown>,
			global: {},
		};
		const run: Run = { requests: [], settled: false };

		const send = async (options: unknown): Promise<unknown> => {
			const given = (options ?? {}) as Record<string, unknown>;
			const copy = { ...given };
			if (given.headers !== null && typeof given.headers === 'object') {
				copy.headers = { ...(given.headers as Record<string, unknown>) };
			}
			const url = requestUrl(copy);
			run.requests.push({ url, options: copy });
			const answer = responder();
			return { statusCode: answer.statusCode, statusMessage: '', headers: { ...answer.headers }, body: Buffer.from(answer.body) };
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

		// Every request of the scenario is for the URL the issue gives for this node.
		for (const request of run.requests) {
			expect(`${request.url.protocol}//${request.url.host}${request.url.pathname}`, 'the URL of the request').toBe(
				`https://api.met.no${shape.path}`,
			);
			expect(Object.fromEntries(request.url.searchParams), 'the query of the request').toStrictEqual(shape.query);
			expect([...request.url.searchParams.keys()].length,'the number of query parameters').toBe(Object.keys(shape.query).length);
		}
		return run;
	}

	/** The run before, which must exist. */
	last(): Run {
		const run = this.runs.at(-1);
		expect(run, 'the node has not run').toBeDefined();
		return run as Run;
	}
}

// Reading the outcome

function failureText(run: Run): string {
	const failure = run.failure as { message?: unknown } | undefined;
	return failure === undefined ? '' : `: ${String(failure.message ?? failure)}`;
}

/** The run raised nothing: execute resolved. */
export function expectRaisedNothing(run: Run): void {
	expect(run.settled, 'the run ended').toBe(true);
	expect(run.failure, `the run raised an error${failureText(run)}`).toBeUndefined();
}

/** The json of every item of every output, in order. The run must have resolved. */
export function outputItems(run: Run): Array<Record<string, unknown>> {
	expectRaisedNothing(run);
	const output = run.output;
	expect(Array.isArray(output), 'execute returns an array of outputs').toBe(true);
	const items: Array<Record<string, unknown>> = [];
	for (const branch of output as unknown[]) {
		expect(Array.isArray(branch), 'each output is an array of items').toBe(true);
		for (const item of branch as unknown[]) {
			const json = (item as { json?: unknown } | null)?.json;
			expect(json !== null && typeof json === 'object', `output item ${items.length + 1} has json`).toBe(true);
			items.push(json as Record<string, unknown>);
		}
	}
	return items;
}

/** The run resolved and its outputs hold `count` items. */
export function expectItems(run: Run, count: number): Array<Record<string, unknown>> {
	const items = outputItems(run);
	expect(items.length, 'the number of output items').toBe(count);
	return items;
}

/** The run resolved with `count` items, each with source.fromStore true and source.lastModified `value`. */
export function expectStoredItems(run: Run, count: number, lastModified: string): void {
	const items = expectItems(run, count);
	items.forEach((item, index) => {
		const source = item.source;
		expect(source !== null && typeof source === 'object', `output item ${index + 1} has a source object`).toBe(true);
		expect((source as Record<string, unknown>).fromStore, `source.fromStore of output item ${index + 1}`).toBe(true);
		expect((source as Record<string, unknown>).lastModified, `source.lastModified of output item ${index + 1}`).toBe(
			lastModified,
		);
	});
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
