// Runs the MET Norway Weather node for Tide Get with Harbour oslo, one input item, a usable
// credential and MET's answer served by the test. Used by empty-tide.steps.mts and
// before-change.test.mts. See README.md in this directory. It is not a test file. Nothing here
// reaches the network.

import { readFileSync } from 'node:fs';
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

export const tideFixture = 'test/fixtures/tidalwater/tw-harbor-oslo.txt';
const tideMeta = 'test/fixtures/tidalwater/tw-harbor-oslo.meta.json';

export const unreadableMessage = 'MET Norway sent a response that could not be read';
export const unreadableCause = 'temporarily-unavailable';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

export type OutputName = 'Simplified' | 'Raw' | 'Selected Fields';

export const outputs: OutputName[] = ['Simplified', 'Raw', 'Selected Fields'];

export type AnswerName =
	| 'status 204 with no body'
	| 'status 200 with an empty body'
	| 'status 200 with a table and no rows'
	| 'the recorded table';

/** The answers of the rows of scenarios 1 and 2. */
export const emptyAnswers: AnswerName[] = ['status 204 with no body', 'status 200 with an empty body'];

export interface RunSetup {
	output: OutputName;
	answer: AnswerName;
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

// The answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOfTide(): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(tideMeta), 'utf8')) as FixtureMeta;
}

/** The lines of the recorded table, without line ends. */
function tideLines(): string[] {
	const text = readFileSync(repoFile(tideFixture), 'utf8');
	const lines = text.split('\n');
	if (lines[lines.length - 1] === '') {
		lines.pop();
	}
	expect(lines.length, `lines of ${tideFixture}`).toBe(730);
	return lines;
}

/** The answer of a row, as the issue describes it, or the recording with the status and headers of its .meta.json. */
export function answerOf(name: AnswerName): Answer {
	switch (name) {
		case 'status 204 with no body':
			return { statusCode: 204, headers: {}, body: Buffer.alloc(0) };
		case 'status 200 with an empty body':
			return {
				statusCode: 200,
				headers: { 'content-type': 'text/plain;charset=UTF-8', 'content-length': '0' },
				body: Buffer.alloc(0),
			};
		case 'status 200 with a table and no rows': {
			const lines = tideLines().slice(0, 9);
			expect(lines[8]?.trim().startsWith('AAR MND DAG TIM MIN'), 'line 9 is the column heading line').toBe(true);
			return {
				statusCode: 200,
				headers: { 'content-type': 'text/plain;charset=UTF-8' },
				body: Buffer.from(lines.map((line) => `${line}\n`).join(''), 'utf8'),
			};
		}
		case 'the recorded table': {
			const meta = metaOfTide();
			const body = readFileSync(repoFile(tideFixture));
			const headers = { ...meta.response.headers, 'content-length': String(body.length) };
			return { statusCode: meta.response.status, headers, body };
		}
		default:
			throw new Error(`No answer named ${String(name)}`);
	}
}

// Requests

/** The URL of a request: url, joined with baseURL when relative, then qs. */
function requestUrl(options: Record<string, unknown>): string {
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
function splitUrl(url: string): { path: string; query: string[] } {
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

/** Exactly one request, for the request tw-harbor-oslo.txt was recorded for, its query in any order. */
export function expectOneTideRequest(result: RunResult, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(1);
	const recorded = metOrigin + metaOfTide().request.path;
	expect(splitUrl(result.sent[0] as string), `${label}: the request`).toStrictEqual(splitUrl(recorded));
}

// Parameters of the node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The parameter values of the item, keyed by parameter name, as n8n holds them in the node.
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

	// An options parameter chooses the option by its name. A list goes to Fields as fieldsValue
	// says. Any other parameter gets the text.
	set(displayName: string, given: string | string[]): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (Array.isArray(given)) {
			value = fieldsValue(property, given);
		} else if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			const matches = options.filter((option) => option.name === given);
			expect(matches.length, `options of ${displayName} named ${given}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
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

/**
 * The value Fields gets for the names, in the form the parameter offers: a `string` parameter gets
 * the names joined by a comma and a space; with `typeOptions.multipleValues` it gets the list; a
 * `multiOptions` parameter gets the values of the options whose value, or else name, is each name.
 */
function fieldsValue(property: NodeProperty, names: string[]): unknown {
	const typeOptions = (property as Record<string, unknown>).typeOptions;
	if (property.type === 'string') {
		const multiple = isObject(typeOptions) && typeOptions.multipleValues === true;
		return multiple ? [...names] : names.join(', ');
	}
	if (property.type === 'multiOptions') {
		expect(Array.isArray(property.options), 'Fields has no options').toBe(true);
		const options = property.options as Array<Record<string, unknown>>;
		return names.map((name) => {
			const option =
				options.find((candidate) => candidate.value === name) ?? options.find((candidate) => candidate.name === name);
			expect(option, `Fields offers ${name}`).toBeDefined();
			return (option as Record<string, unknown>).value;
		});
	}
	return expect.fail(`Fields is of type ${String(property.type)}, not string or multiOptions`);
}

// Running the node

/**
 * Runs execute once for one input item: Resource Tide, Operation Get, Output as given, Harbour
 * oslo and, for Selected Fields, Fields total. The first request gets the answer, any later one
 * 404 with an empty body.
 */
export async function runTide(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.set('Resource', 'Tide');
	parameters.set('Operation', 'Get');
	parameters.set('Output', setup.output);
	parameters.set('Harbour', 'oslo');
	if (setup.output === 'Selected Fields') {
		parameters.set('Fields', ['total']);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-77-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const answer = answerOf(setup.answer);
	const result: RunResult = { sent: [] };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const given = position === 0 ? answer : { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: given.statusCode,
			statusMessage: '',
			headers: { ...given.headers },
			body: Buffer.from(given.body),
		};
	};

	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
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
export function outputItems(result: RunResult, label: string): Item[] {
	if (result.failure !== undefined) {
		expect.fail(`${label}: execute threw ${failureText(result.failure)}`);
	}
	expect(result.items, `${label}: the node has not run`).toBeDefined();
	return result.items as Item[];
}

/** execute resolved and gave no item on any output. */
export function expectNoItems(result: RunResult, label: string): void {
	expect(outputItems(result, label).length, `${label}: output items`).toBe(0);
}

/** execute resolved and no item has an error key. */
export function expectNoFailure(result: RunResult, label: string): void {
	const items = outputItems(result, label);
	for (const item of items) {
		expect(has(item.json ?? {}, 'error'), `${label}: an output item has an error key`).toBe(false);
	}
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

/** The recorded table with Selected Fields total: the count of items, each with exactly total and source. */
export function expectTotalItems(result: RunResult, count: number, label: string): Item[] {
	const items = outputItems(result, label);
	expect(items.length, `${label}: output items`).toBe(count);
	items.forEach((item, index) => {
		expect(Object.keys(item.json).sort(), `${label}: the keys of item ${index + 1}`).toStrictEqual(['source', 'total']);
		expect(isObject(item.json.source), `${label}: source of item ${index + 1} is an object`).toBe(true);
	});
	return items;
}

/** The first item has the total given. */
export function expectFirstTotal(items: Item[], total: number, label: string): void {
	expect(items.length, `${label}: output items`).toBeGreaterThan(0);
	expect((items[0] as Item).json.total, `${label}: total of the first item`).toBe(total);
}
