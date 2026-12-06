// Runs the MET Norway Weather node with Sun and Moon, Get Sun Events or Get Moon Events (Latitude
// 60.3913, Longitude 5.3221, Date 2026-12-04, Offset +01:00), Output Simplified or Raw, for one
// input item, with MET's answer served by the test. Used by source.steps.mts and
// before-change.test.mts. See README.md in this directory. Nothing here reaches the network.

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

/** Sun is Get Sun Events, Moon is Get Moon Events. */
export type Resource = 'Sun' | 'Moon';
export type Output = 'Simplified' | 'Raw';

// Latitude, Longitude, Date and Offset of both operations, as the issue gives them.
const place: Array<[string, string]> = [
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
	['Date', '2026-12-04'],
	['Offset', '+01:00'],
];
// The query both recordings answer, as raw text.
const placeQuery = ['lat=60.3913', 'lon=5.3221', 'date=2026-12-04', 'offset=%2B01:00'];

/** What each operation of the issue is set to, asks for and is answered with. */
export const resources: Record<
	Resource,
	{
		settings: Array<[string, string]>;
		url: string;
		query: string[];
		fixture: string;
		simplifiedItems: number;
		expires: string;
		lastModified: string;
		product: string;
	}
> = {
	Sun: {
		settings: [['Resource', 'Sun and Moon'], ['Operation', 'Get Sun Events'], ...place],
		url: 'https://api.met.no/weatherapi/sunrise/3.0/sun',
		query: placeQuery,
		fixture: 'test/fixtures/sunrise/sr-sun-bergen-winter.json',
		simplifiedItems: 4,
		expires: '2026-12-03T21:26:57Z',
		lastModified: '2026-12-03T21:20:09Z',
		product: 'sunrise/3.0',
	},
	Moon: {
		settings: [['Resource', 'Sun and Moon'], ['Operation', 'Get Moon Events'], ...place],
		url: 'https://api.met.no/weatherapi/sunrise/3.0/moon',
		query: placeQuery,
		fixture: 'test/fixtures/sunrise/sr-moon-bergen-winter.json',
		simplifiedItems: 4,
		expires: '2026-12-03T21:26:45Z',
		lastModified: '2026-12-03T21:20:16Z',
		product: 'sunrise/3.0',
	},
};

/** The clock of the scenarios that set one. */
export const clockTime = '2026-12-03T21:21:00Z';
// What the clock reads while the request is on its way, before the answer is received.
const clockBeforeAnswer = '2026-12-03T21:10:00Z';

export const attribution = 'Data from MET Norway';
export const licenceUrl = 'https://api.met.no/license_data.html';
export const sourceKeys = [
	'fetchedAt',
	'revalidatedAt',
	'expires',
	'lastModified',
	'fromStore',
	'product',
	'attribution',
	'licenceUrl',
];
/** The keys of the source of a simplified item: those of a raw item and the derived marking. */
export const simplifiedSourceKeys = [...sourceKeys, 'derived', 'derivedNote'];
export const derived = ['timeUtc'];
export const derivedNote =
	'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

export interface RunSetup {
	resource: Resource;
	output: Output;
	answer: Answer;
	/** When true, the clock reads clockTime from the moment the answer is handed to the node. */
	clock: boolean;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

/**
 * The recording of a resource: the body of the file with the status and headers of its
 * .meta.json. The body is gzip-compressed, as the recorded content-encoding says, and
 * content-length is the compressed size.
 */
export function recordedAnswer(resource: Resource): Answer {
	const file = resources[resource].fixture;
	const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** Scenario 4: status 200, the body of the recording uncompressed, and only Content-Type. */
export function headerlessAnswer(resource: Resource): Answer {
	return {
		statusCode: 200,
		headers: { 'content-type': 'application/json' },
		body: readFileSync(repoFile(resources[resource].fixture)),
	};
}

// Parameters of the node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

export function isObject(value: unknown): value is Record<string, unknown> {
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
	private find(displayName: string): { property: NodeProperty; collection?: NodeProperty } {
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

// Running the node

/** Runs execute once for one input item with the settings and the answer given. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const parameters = new ItemParameters(properties as NodeProperty[]);
	for (const [displayName, given] of [...resources[setup.resource].settings, ['Output', setup.output]]) {
		parameters.set(displayName as string, given as string);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-70-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { sent: [] };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(requestUrl((options ?? {}) as Record<string, unknown>));
		const answer = position === 0 ? setup.answer : { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		if (setup.clock) {
			// The answer is received now.
			vi.setSystemTime(new Date(clockTime));
		}
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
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

	if (setup.clock) {
		// Only Date is faked, so timers run as usual. The clock stands still until the answer arrives.
		vi.useFakeTimers({ toFake: ['Date'], now: new Date(clockBeforeAnswer) });
	}
	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	} finally {
		vi.useRealTimers();
	}
	return result;
}

// Reading the result

/**
 * The output items of a run of the operation and output given. Fails when execute threw, when the
 * request was not the one the recording answers, or when the count of items is not the one the
 * issue gives: 4 in Simplified output and 1 in Raw output.
 */
export function outputItems(result: RunResult, resource: Resource, output: Output): Item[] {
	if (result.failure !== undefined) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(result.items, 'the node has not run').toBeDefined();
	const expected = resources[resource];
	expect(result.sent.length, 'requests sent').toBe(1);
	const [path, query = ''] = (result.sent[0] as string).split('?');
	expect(path, 'URL of the request').toBe(expected.url);
	expect(query.split('&').sort(), 'query of the request').toStrictEqual([...expected.query].sort());
	const items = result.items as Item[];
	expect(items.length, 'output items').toBe(output === 'Raw' ? 1 : expected.simplifiedItems);
	return items;
}

/** The source of an output item: json.source, which must be a plain object. */
export function sourceOf(item: Item, index: number): Record<string, unknown> {
	const source = item.json.source;
	expect(isObject(source), `item ${index + 1} has a source object`).toBe(true);
	return source as Record<string, unknown>;
}

/** Checks that a value is an ISO 8601 UTC string that denotes the instant given. */
export function expectInstant(value: unknown, instant: string, label: string): void {
	expect(typeof value, `${label} is a string`).toBe('string');
	expect(value as string, `${label} is ISO 8601 UTC`).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
	expect(Date.parse(value as string), `${label} denotes ${instant}, not ${String(value)}`).toBe(Date.parse(instant));
}
