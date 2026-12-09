// Test support for the ROA-98 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A session runs the MET Norway Weather node as Weather Alert Get with
// a fake execution context and keeps its workflow static data as JSON text between runs, as n8n
// saves it. During a run, Date and the timers are vitest's fakes, and the fake clock moves on
// whenever the node waits for a timer, so the spacing of requests costs no real time. Between runs
// the timers are real. The store is read with storedEntries from nodes/MetNorwayWeather/store.ts,
// as ROA-25 fixes it. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { storedEntries } from '../../../nodes/MetNorwayWeather/store.ts';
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
/** Real time a scenario or a step may take. */
export const scenarioTimeoutMs = 30_000;

/** The alert of the recorded CAP file. */
export const firstId = '2.49.0.1.578.0.261203220000.0847_1_0';
/** The normalised URL of the entry of the first id. */
export const firstUrl = `https://api.met.no/weatherapi/metalerts/2.0/current?cap=${firstId}`;

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Responder = () => Answer;

export interface SentRequest {
	options: Record<string, unknown>;
}

export interface Run {
	ids: string[];
	requests: SentRequest[];
	settled: boolean;
	output?: unknown;
	failure?: unknown;
}

// Recorded responses

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
	body_file: string;
}

/** The status and headers of X.meta.json, the body gzip-compressed, content-length its length. */
export function recordedAnswer(recording: string): Responder {
	const metaFile = repoFile(`test/fixtures/metalerts/${recording}.meta.json`);
	const meta = JSON.parse(readFileSync(metaFile, 'utf8')) as FixtureMeta;
	const headers: Record<string, string> = { ...meta.response.headers, 'content-encoding': 'gzip' };
	const body = gzipSync(readFileSync(repoFile(`test/fixtures/metalerts/${meta.body_file}`)));
	headers['content-length'] = String(body.length);
	return () => ({ statusCode: meta.response.status, headers: { ...headers }, body: Buffer.from(body) });
}

/** The 20 ids 2.49.0.1.578.0.261203220000.0847_2_0 to 2.49.0.1.578.0.261203220000.0847_2_19. */
export const twentyIds: string[] = Array.from({ length: 20 }, (_, index) => `2.49.0.1.578.0.261203220000.0847_2_${index}`);

/** The ids from `first` to `last`, which differ only in the number after the last underscore. */
export function idRange(count: number, first: string, last: string): string[] {
	const split = (id: string): [string, number] => {
		const at = id.lastIndexOf('_');
		return [id.slice(0, at + 1), Number(id.slice(at + 1))];
	};
	const [prefix, from] = split(first);
	const [lastPrefix, to] = split(last);
	expect(lastPrefix, 'the ids of the range share their prefix').toBe(prefix);
	const ids: string[] = [];
	for (let number = from; number <= to; number += 1) {
		ids.push(`${prefix}${number}`);
	}
	expect(ids.length, `ids from ${first} to ${last}`).toBe(count);
	return ids;
}

// Parameters of the node

// The parameter values of one input item, keyed by parameter name, as n8n holds them.
class NodeParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	private has(name: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.values, name);
	}

	private value(name: string, depth = 0): unknown {
		if (this.has(name)) {
			return this.values[name];
		}
		const shown = this.properties.find((property) => property.name === name && this.isShown(property, depth));
		return shown === undefined ? undefined : structuredClone(shown.default);
	}

	private isShown(property: NodeProperty, depth = 0): boolean {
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

	// Sets a parameter given by display name. An option is the one with that name. A text field
	// gets the text.
	setByDisplayName(displayName: string, given: string): void {
		const shown = this.properties.filter((property) => property.displayName === displayName && this.isShown(property));
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		const property = shown[0] as NodeProperty;
		const name = String(property.name);
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has options`).toBe(true);
			const option = (property.options as Array<Record<string, unknown>>).find((candidate) => candidate.name === given);
			expect(option, `parameter ${displayName} offers no option ${given}`).toBeDefined();
			this.values[name] = (option as Record<string, unknown>).value;
		} else {
			expect(property.type, `parameter ${displayName} is a text field`).toBe('string');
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

// Resource Weather Alert, Operation Get, Output Raw and the id, in that order.
const settingsOf = (id: string): Array<[string, string]> => [
	['Resource', 'Weather Alert'],
	['Operation', 'Get'],
	['Output', 'Raw'],
	['Alert ID or URL', id],
];

// Running the node

function realTurn(): Promise<void> {
	return new Promise((resolve) => {
		setImmediate(resolve);
	});
}

/** One MET Norway Weather node, used as Weather Alert Get, whose static data is kept between runs. */
export class AlertGetSession {
	/** The node's static data, as JSON text. */
	staticData = '{}';
	runs: Run[] = [];

	/** Runs the node once at `at` with one input item for each id, MET answering with `responder`. */
	async run(ids: string[], at: string, responder: Responder): Promise<Run> {
		const node = await loadWeatherNode();
		const credential = await loadWeatherCredential();
		const properties = node.instance.description.properties;
		expect(Array.isArray(properties), 'the node description has a properties list').toBe(true);
		expect(typeof node.instance.execute, 'the node has an execute method').toBe('function');
		const parameters = ids.map((id) => {
			const itemParameters = new NodeParameters(properties as NodeProperty[]);
			for (const [displayName, given] of settingsOf(id)) {
				itemParameters.setByDisplayName(displayName, given);
			}
			return itemParameters;
		});

		const version = node.instance.description.version;
		const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
		const inode: INode = {
			id: 'roa-98-met-norway-weather',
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
		const run: Run = { ids, requests: [], settled: false };

		const send = async (options: unknown): Promise<unknown> => {
			const given = (options ?? {}) as Record<string, unknown>;
			const copy = { ...given };
			if (given.headers !== null && typeof given.headers === 'object') {
				copy.headers = { ...(given.headers as Record<string, unknown>) };
			}
			run.requests.push({ options: copy });
			const answer = responder();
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
			getInputData: () => ids.map(() => ({ json: {} })),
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
				if (Date.now() > fakeDeadline || seconds * 1000 + nanoseconds / 1_000_000 > realRunLimitMs) {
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

	/** The number of requests sent in all runs of the session. */
	requestsSent(): number {
		return this.runs.reduce((total, run) => total + run.requests.length, 0);
	}

	/** The entries storedEntries returns for the node's static data. */
	entries(): Array<Record<string, unknown>> {
		const entries: unknown = storedEntries(JSON.parse(this.staticData));
		expect(Array.isArray(entries), 'storedEntries returns an array').toBe(true);
		return (entries as unknown[]).map((entry, index) => {
			expect(entry !== null && typeof entry === 'object', `stored entry ${index + 1} is an object`).toBe(true);
			return entry as Record<string, unknown>;
		});
	}
}

// Reading the outcome

function hasBody(entry: Record<string, unknown>): boolean {
	return entry.body !== undefined && entry.body !== null;
}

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
	expect((items as unknown[]).length, 'number of output items').toBe(run.ids.length);
	return (items as unknown[]).map((item, index) => {
		const json = (item as { json?: unknown } | null)?.json;
		expect(json !== null && typeof json === 'object', `output item ${index + 1} has json`).toBe(true);
		return json as Record<string, unknown>;
	});
}

/** The run sent exactly `count` requests. */
export function expectRequests(run: Run, count: number): void {
	expect(run.requests.length, 'the requests sent in the run').toBe(count);
}

/** The run sent exactly one request, with no If-Modified-Since header of a defined value. */
export function expectOneRequestWithoutIfModifiedSince(run: Run): void {
	expectRequests(run, 1);
	const headers = (run.requests[0] as SentRequest).options.headers;
	const values =
		headers !== null && typeof headers === 'object'
			? Object.entries(headers as Record<string, unknown>).filter(
					([key, value]) => key.toLowerCase() === 'if-modified-since' && value !== undefined,
				)
			: [];
	expect(values, 'the If-Modified-Since headers of the request').toStrictEqual([]);
}

/** The run resolved with one item, whose source.fromStore is the boolean given. */
export function expectOneItemFromStore(run: Run, fromStore: boolean): void {
	const items = outputItems(run);
	expect(items.length, 'number of output items').toBe(1);
	const source = (items[0] as Record<string, unknown>).source;
	expect(source !== null && typeof source === 'object', 'the item has a source object').toBe(true);
	expect((source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(fromStore);
}

/** The run failed with a NodeOperationError, not a NodeApiError, whose message is exactly `message`. */
export function expectInputError(run: Run, message: string): void {
	expect(run.failure, 'the run failed').toBeDefined();
	const given = (run.failure as { message?: unknown }).message;
	expect(run.failure instanceof NodeOperationError, `the error is a NodeOperationError: ${String(given)}`).toBe(true);
	expect(run.failure instanceof NodeApiError, `the error is not a NodeApiError: ${String(given)}`).toBe(false);
	expect(given, 'the message').toBe(message);
}

/** storedEntries returns exactly one entry, whose url is `url`. It is returned. */
export function expectOneEntry(session: AlertGetSession, url: string): Record<string, unknown> {
	const entries = session.entries();
	expect(
		entries.map((entry) => entry.url),
		'the urls of the stored entries',
	).toStrictEqual([url]);
	return entries[0] as Record<string, unknown>;
}

/** The entry's nextAllowedAt, a number of milliseconds or a string Date.parse reads, is `instant`. */
export function expectNextAllowedAt(entry: Record<string, unknown>, instant: string): void {
	const value = entry.nextAllowedAt;
	expect(typeof value === 'number' || typeof value === 'string', 'nextAllowedAt is a number or a string').toBe(true);
	const ms = typeof value === 'number' ? value : Date.parse(value as string);
	expect(new Date(ms).toISOString(), 'the next allowed time').toBe(new Date(instant).toISOString());
}

/** Every run so far resolved with one item per input item. */
export function expectAllSucceeded(session: AlertGetSession): void {
	for (const run of session.runs) {
		outputItems(run);
	}
}

/** The number of entries whose body is neither undefined nor null. */
export function storedBodies(session: AlertGetSession): number {
	return session.entries().filter(hasBody).length;
}

/** No entry whose url is `url` holds a body. An entry may be returned without a body or not at all. */
export function expectNoBodyFor(session: AlertGetSession, url: string): void {
	const withBody = session.entries().filter((entry) => entry.url === url && hasBody(entry));
	expect(withBody.length, `entries for ${url} with a body`).toBe(0);
}
