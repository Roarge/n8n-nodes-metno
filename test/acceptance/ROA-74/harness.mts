// Runs the MET Norway Weather node for one or more input items, with Output Simplified, a usable
// credential and MET's answers served by the test. Used by undecodable.steps.mts and
// before-change.test.mts. See README.md in this directory. It is not a test file. Nothing here
// reaches the network.

import { readFileSync } from 'node:fs';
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
const metOrigin = 'https://api.met.no/weatherapi';

export const marineFixture = 'test/fixtures/metalerts/ma-current-en-marine.json';
export const englishFixture = 'test/fixtures/metalerts/ma-current-en.json';

export const unreadableMessage = 'MET Norway sent a response that could not be read';
export const unreadableCause = 'temporarily-unavailable';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

/** One setting of an input item: a parameter by display name and its value as typed. */
export type Setting = [displayName: string, value: string];

export interface RunSetup {
	/** One list of settings per input item, applied after Resource, Operation and Output. */
	items: Setting[][];
	/** Answers by position of the request. A request beyond them gets 404 with an empty body. */
	answers: Answer[];
	continueOnFail: boolean;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

// The settings of the scenarios: Weather Alert Get Many and Output Simplified are set for every item.
export const marineSettings: Setting[] = [
	['Language', 'en'],
	['Geographic Domain', 'marine'],
];
export const englishSettings: Setting[] = [['Language', 'en']];

// The bodies of the examples

export type BodyName = 'corrupt gzip' | 'gzip cut off' | 'corrupt deflate';

export interface Row {
	body: BodyName;
	encoding: string;
}

/** The rows of both Scenario Outlines, as the issue gives them. */
export const rows: Row[] = [
	{ body: 'corrupt gzip', encoding: 'gzip' },
	{ body: 'gzip cut off', encoding: 'gzip' },
	{ body: 'corrupt deflate', encoding: 'deflate' },
];

/**
 * The bytes of a body of the examples. Corrupt gzip: a gzip header of ten bytes and 64 bytes ff.
 * Gzip cut off: the first 500 bytes of ma-current-en-marine.json compressed with gzipSync and its
 * defaults (5013 bytes in all). Corrupt deflate: a zlib header of two bytes and 64 bytes ff.
 */
export function bodyOf(name: string): Buffer {
	switch (name) {
		case 'corrupt gzip':
			return Buffer.concat([
				Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03]),
				Buffer.alloc(64, 0xff),
			]);
		case 'gzip cut off': {
			const whole = gzipSync(readFileSync(repoFile(marineFixture)));
			expect(whole.length, 'the gzip-compressed length of ma-current-en-marine.json').toBe(5013);
			return Buffer.from(whole.subarray(0, 500));
		}
		case 'corrupt deflate':
			return Buffer.concat([Buffer.from([0x78, 0x9c]), Buffer.alloc(64, 0xff)]);
		default:
			throw new Error(`No body named ${name} in the examples`);
	}
}

/** A described answer: the status, only the headers content-type and content-encoding, and the body. */
export function describedAnswer(statusCode: number, contentType: string, encoding: string, body: string): Answer {
	return {
		statusCode,
		headers: { 'content-type': contentType, 'content-encoding': encoding },
		body: bodyOf(body),
	};
}

/** The described answer of a row: status 200, content-type application/json. */
export function rowAnswer(row: Row): Answer {
	return describedAnswer(200, 'application/json', row.encoding, row.body);
}

// Recorded answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(jsonFile: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

/**
 * A recorded answer: the body of the file with the status and headers of its .meta.json. The
 * body is gzip-compressed, as the recorded content-encoding says, and content-length is its size.
 */
export function recordedAnswer(jsonFile: string): Answer {
	const meta = metaOf(jsonFile);
	const plain = readFileSync(repoFile(jsonFile));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** The URL the recording answered: MET's origin and /weatherapi, then the recorded request path. */
export function recordedUrl(jsonFile: string): string {
	return metOrigin + metaOf(jsonFile).request.path;
}

/** The number of features of a recording, one simplified item each. */
export function recordedFeatures(jsonFile: string): number {
	const body = JSON.parse(readFileSync(repoFile(jsonFile), 'utf8')) as { features?: unknown[] };
	expect(Array.isArray(body.features), `${jsonFile} has features`).toBe(true);
	return (body.features as unknown[]).length;
}

// Requests

/** The URL of a request: url, joined with baseURL when relative, then qs. */
export function requestUrl(options: Record<string, unknown>): string {
	let url = typeof options.url === 'string' ? options.url : '';
	const base = options.baseURL;
	if (typeof base === 'string' && base !== '' && !/^[a-z]+:\/\//i.test(url)) {
		url = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
	}
	const qs = options.qs;
	if (qs !== null && typeof qs === 'object') {
		const extra = Object.entries(qs as Record<string, unknown>)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (extra.length > 0) {
			url += (url.includes('?') ? '&' : '?') + extra.join('&');
		}
	}
	return url;
}

/** The path of a URL and its query as decoded name=value texts, sorted, so order does not count. */
export function splitUrl(url: string): { path: string; query: string[] } {
	const [path = '', query = ''] = url.split('?');
	const pairs =
		query === ''
			? []
			: query.split('&').map((pair) => {
					const [name = '', value = ''] = pair.split('=');
					return `${decodeURIComponent(name)}=${decodeURIComponent(value)}`;
				});
	return { path, query: pairs.sort() };
}

/** Expects the URL to be the recorded request of the file, with its query in any order. */
export function expectRecordedRequest(url: string | undefined, jsonFile: string, label: string): void {
	expect(url, `${label}: a request`).toBeDefined();
	expect(splitUrl(url as string), `${label}: the request`).toStrictEqual(splitUrl(recordedUrl(jsonFile)));
}

/** Exactly two requests: the first for Language en and Geographic Domain marine, the second for Language en. */
export function expectOneRequestPerItem(result: RunResult, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(2);
	expectRecordedRequest(result.sent[0], marineFixture, `${label}: the request of the first item`);
	expectRecordedRequest(result.sent[1], englishFixture, `${label}: the request of the second item`);
}

// Parameters of the node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The parameter values of one item, keyed by parameter name, as n8n holds them in the node.
class ItemParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	value(name: string, depth = 0): unknown {
		if (has(this.values, name)) {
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

	// The one shown parameter with this display name, at the top level or inside a shown collection.
	find(displayName: string): { property: NodeProperty; collection?: NodeProperty } {
		const found: Array<{ property: NodeProperty; collection?: NodeProperty }> = [];
		for (const property of this.properties) {
			if (!this.isShown(property)) {
				continue;
			}
			if (property.displayName === displayName) {
				found.push({ property });
			}
			if (property.type === 'collection' && Array.isArray(property.options)) {
				for (const child of property.options as NodeProperty[]) {
					if (child?.displayName === displayName) {
						found.push({ property: child, collection: property });
					}
				}
			}
		}
		expect(found.length, `parameters named ${displayName} shown for the values set so far`).toBe(1);
		return found[0] as { property: NodeProperty; collection?: NodeProperty };
	}

	// Resource, Operation and Output choose an option by its name, any other options parameter by
	// its value, or else by its name ignoring case. A string parameter gets the text.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			const byName = ['Resource', 'Operation', 'Output'].includes(displayName);
			let matches = byName
				? options.filter((option) => option.name === given)
				: options.filter((option) => option.value === given);
			if (!byName && matches.length === 0) {
				matches = options.filter((option) => String(option.name).toLowerCase() === given.toLowerCase());
			}
			expect(matches.length, `options of ${displayName} that match ${given}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
		} else if (property.type === 'number') {
			value = Number(given);
		}
		const name = String(property.name);
		if (collection === undefined) {
			this.values[name] = value;
		} else {
			const collectionName = String(collection.name);
			const current = this.value(collectionName);
			this.values[collectionName] = { ...(isObject(current) ? current : {}), [name]: value };
		}
	}

	get(path: string, rest: unknown[]): unknown {
		const [first, ...keys] = path.split('.');
		let current: unknown = this.value(first as string);
		for (const key of keys) {
			current = isObject(current) ? current[key] : undefined;
		}
		if (current === undefined) {
			if (rest.length > 0) {
				return rest[0];
			}
			throw new Error(`Could not get parameter ${path}`);
		}
		return current;
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}
}

// Running the node

/** Runs execute once, for Weather Alert Get Many with Output Simplified, with the items and answers given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const perItem = setup.items.map((settings) => {
		const parameters = new ItemParameters(properties as NodeProperty[]);
		parameters.set('Resource', 'Weather Alert');
		parameters.set('Operation', 'Get Many');
		parameters.set('Output', 'Simplified');
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given);
		}
		return parameters;
	});
	expect(perItem.length, 'input items').toBeGreaterThan(0);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-74-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [] };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const answer = setup.answers[position] ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const context = {
		getInputData: () => setup.items.map(() => ({ json: {} })),
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			const parameters = perItem[itemIndex];
			if (parameters === undefined) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, rest);
		},
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		continueOnFail: () => setup.continueOnFail,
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

	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

// Reading the result

function failureText(failure: unknown): string {
	if (failure instanceof Error) {
		return `${failure.constructor.name} with the message ${JSON.stringify(failure.message)}`;
	}
	return String(failure);
}

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult): Item[] {
	if (result.failure !== undefined) {
		expect.fail(`execute threw ${failureText(result.failure)}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	return result.items as Item[];
}

/**
 * The node stopped with the unreadable answer: execute threw a NodeApiError whose failure cause is
 * temporarily-unavailable and whose message is MET Norway sent a response that could not be read.
 */
export function expectUnreadableStop(result: RunResult, label: string): void {
	expect(result.failure, `${label}: execute threw`).toBeDefined();
	expect(result.failure instanceof NodeApiError, `${label}: an API error, not ${failureText(result.failure)}`).toBe(
		true,
	);
	const error = result.failure as NodeApiError & { failure?: { cause?: unknown } };
	expect(error.failure?.cause, `${label}: failure.cause`).toBe(unreadableCause);
	expect(error.message, `${label}: the message`).toBe(unreadableMessage);
}

/**
 * The input item an output item is paired with. pairedItem may be the index, { item } or a list
 * of exactly one { item }.
 */
export function pairedIndex(item: Item): number | undefined {
	let paired = item.pairedItem;
	if (Array.isArray(paired)) {
		paired = paired.length === 1 ? paired[0] : undefined;
	}
	if (typeof paired === 'number') {
		return paired;
	}
	return isObject(paired) && typeof paired.item === 'number' ? paired.item : undefined;
}

/** The first output item is exactly { error: the unreadable message }, paired with input item 0. */
export function expectUnreadableItemFirst(items: Item[], label: string): void {
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	expect(items[0]?.json, `${label}: the first output item`).toStrictEqual({ error: unreadableMessage });
	expect(pairedIndex(items[0] as Item), `${label}: the first output item is paired with`).toBe(0);
}

/** The json of an item without source.fetchedAt, which is the time the answer was received. */
export function comparable(item: Item): Record<string, unknown> {
	const json = structuredClone(item.json);
	if (isObject(json.source)) {
		delete json.source.fetchedAt;
	}
	return json;
}

/**
 * The simplified items of ma-current-en.json for Language en alone: what the node gives when it
 * runs that input alone, with Continue On Fail off and the recording as MET's answer. The run must
 * send exactly the recorded request, must not fail, and must give one item per alert, 37 in all.
 */
export async function englishItems(): Promise<Item[]> {
	expect(recordedFeatures(englishFixture), 'alerts in ma-current-en.json').toBe(37);
	const alone = await runNode({
		items: [englishSettings],
		answers: [recordedAnswer(englishFixture)],
		continueOnFail: false,
	});
	expect(alone.sent.length, 'requests of Language en alone').toBe(1);
	expectRecordedRequest(alone.sent[0], englishFixture, 'Language en alone');
	const items = outputItems(alone);
	expect(items.length, 'simplified items of ma-current-en.json, one per alert').toBe(37);
	for (const item of items) {
		expect(has(item.json, 'error'), 'an item of ma-current-en.json holds error').toBe(false);
	}
	return items;
}

/** Expects the items to be the simplified items given, in order, each paired with input item n. */
export function expectSimplified(actual: Item[], expected: Item[], pairedWith: number, label: string): void {
	expect(actual.length, `${label}: number of items`).toBe(expected.length);
	actual.forEach((item, index) => {
		expect(comparable(item), `${label}: item ${index + 1}`).toStrictEqual(comparable(expected[index] as Item));
		expect(pairedIndex(item), `${label}: item ${index + 1} is paired with`).toBe(pairedWith);
	});
}
