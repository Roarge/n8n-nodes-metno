// Runs the MET Norway Weather node for one or more input items, with Output Simplified, a usable
// credential and MET's answers served by the test. Used by refused.steps.mts and
// before-change.test.mts. See README.md in this directory. Nothing here reaches the network.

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

export const countyDescription =
	'The county code, one or two digits such as 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

/**
 * One setting of an input item: a parameter by display name and its value. A text is the value
 * as typed, null stands for an expression that resolves to null.
 */
export type Setting = [displayName: string, value: string | null];

export interface RunSetup {
	resource: string;
	operation: string;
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

// The rows of the Scenario Outline of criterion 1, as the issue gives them.

export interface Row {
	resource: string;
	operation: string;
	refused: string;
	good: string;
	answer: string;
}

export const rows: Row[] = [
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		refused: 'Language "en" and County "4a"',
		good: 'Language "en" and Geographic Domain "marine"',
		answer: 'test/fixtures/metalerts/ma-current-en-marine.json',
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		refused: 'Language "en", Latitude 60.3913 and Longitude left empty',
		good: 'Language "en" and Geographic Domain "marine"',
		answer: 'test/fixtures/metalerts/ma-current-en-marine.json',
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		refused: 'Latitude 91, Longitude 5.3221 and Detail "Compact"',
		good: 'Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"',
		answer: 'test/fixtures/locationforecast/lf-compact-bergen.json',
	},
	{
		resource: 'Nowcast',
		operation: 'Get',
		refused: 'Latitude 60.3913 and Longitude 181',
		good: 'Latitude 60.3913 and Longitude 5.3221',
		answer: 'test/fixtures/nowcast/nc-complete-bergen.json',
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		refused: 'Latitude 91, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"',
		good: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"',
		answer: 'test/fixtures/sunrise/sr-sun-bergen-winter.json',
	},
];

/**
 * The settings of an input as the issue writes it, such as `Language "en", Latitude 60.3913 and
 * Longitude left empty`. A quoted value or a number is set as its text. A parameter left empty
 * is not set at all, so it keeps its default.
 */
export function parseInput(text: string): Setting[] {
	const parts = text.split(/, | and (?=[A-Z])/);
	const settings: Setting[] = [];
	for (const part of parts) {
		const match = /^([A-Z][A-Za-z ]*?) (?:"([^"]*)"|(-?\d+(?:\.\d+)?)|left empty)$/.exec(part.trim());
		expect(match, `the input part ${part} of ${text}`).not.toBeNull();
		const [, name, quoted, number] = match as RegExpExecArray;
		const value = quoted ?? number;
		if (value !== undefined) {
			settings.push([name as string, value]);
		}
	}
	return settings;
}

// Answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(jsonFile: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

/**
 * A recorded answer: the body of the file with the status and headers of its .meta.json. The
 * body is gzip-compressed, as the recorded content-encoding says.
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

/**
 * The number of entries of a recording that give one simplified item each: its features, or its
 * time steps. Undefined when it has neither, as a Sun and Moon recording.
 */
export function recordedEntries(jsonFile: string): number | undefined {
	const body = JSON.parse(readFileSync(repoFile(jsonFile), 'utf8')) as {
		features?: unknown[];
		properties?: { timeseries?: unknown[] };
	};
	if (Array.isArray(body.features)) {
		return body.features.length;
	}
	return Array.isArray(body.properties?.timeseries) ? body.properties.timeseries.length : undefined;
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
	const pairs = query === '' ? [] : query.split('&').map((pair) => {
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
	// its value, or else by its name ignoring case. A string parameter gets the text, a number
	// parameter its number. null is kept as null, whatever the type.
	set(displayName: string, given: string | null): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (given !== null && property.type === 'options') {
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
		} else if (given !== null && property.type === 'number') {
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

/** The description of the parameter with this display name, shown for the resource and operation. */
export async function parameterDescription(resource: string, operation: string, displayName: string): Promise<unknown> {
	const node = await loadWeatherNode();
	const parameters = new ItemParameters(node.instance.description.properties as NodeProperty[]);
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	return (parameters.find(displayName).property as Record<string, unknown>).description;
}

// Running the node

/** Runs execute once with the settings, input items and answers given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const perItem = setup.items.map((settings) => {
		const parameters = new ItemParameters(properties as NodeProperty[]);
		parameters.set('Resource', setup.resource);
		parameters.set('Operation', setup.operation);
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
		id: 'roa-71-node',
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

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult): Item[] {
	if (result.failure !== undefined) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	return result.items as Item[];
}

/** The input error execute threw: a NodeOperationError that is not a NodeApiError. */
export function inputError(result: RunResult, label: string): NodeOperationError {
	expect(result.failure, `${label}: execute threw`).toBeInstanceOf(NodeOperationError);
	expect(result.failure instanceof NodeApiError, `${label}: the error is no API error`).toBe(false);
	return result.failure as NodeOperationError;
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

/** The json of an item without source.fetchedAt, which is the time the answer was received. */
export function comparable(item: Item): Record<string, unknown> {
	const json = structuredClone(item.json);
	if (isObject(json.source)) {
		delete json.source.fetchedAt;
	}
	return json;
}

/**
 * The simplified items of a recording for one input: what the node gives when it runs that input
 * alone, with Continue On Fail off and the recording as MET's answer. The run must send exactly
 * the recorded request, must not fail, and must give one item per feature or time step of the
 * recording where it has them.
 */
export async function simplifiedItemsOf(
	resource: string,
	operation: string,
	settings: Setting[],
	jsonFile: string,
): Promise<Item[]> {
	const alone = await runNode({
		resource,
		operation,
		items: [settings],
		answers: [recordedAnswer(jsonFile)],
		continueOnFail: false,
	});
	expect(alone.sent.length, `requests of the input alone with ${jsonFile}`).toBe(1);
	expectRecordedRequest(alone.sent[0], jsonFile, `the input alone with ${jsonFile}`);
	const items = outputItems(alone);
	expect(items.length, `simplified items of ${jsonFile}`).toBeGreaterThan(0);
	const entries = recordedEntries(jsonFile);
	if (entries !== undefined) {
		expect(items.length, `simplified items of ${jsonFile}, one per entry`).toBe(entries);
	}
	for (const item of items) {
		expect(has(item.json, 'error'), `an item of ${jsonFile} holds error`).toBe(false);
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

/** The message of the input error the node gives for these settings alone, with Continue On Fail off. */
export async function refusalOf(resource: string, operation: string, settings: Setting[]): Promise<string> {
	const alone = await runNode({ resource, operation, items: [settings], answers: [], continueOnFail: false });
	expect(alone.sent.length, 'requests sent for the refused input alone').toBe(0);
	return inputError(alone, 'the refused input alone').message;
}
