// Runs the MET Norway Weather node for one or two input items, with a usable credential and MET's
// answers served by the test. Used by continue-on-fail.steps.mts and before-change.test.mts. See
// README.md in this directory. It is not a test file. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, repoFile, type NodeProperty } from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

/** One setting of an input item: a parameter by display name and its value as written. */
export type Setting = [displayName: string, value: string];

// Recorded answers

const fixtureFolders: Record<string, string> = {
	lf: 'locationforecast',
	nc: 'nowcast',
	ss: 'subseasonal',
	of: 'oceanforecast',
	aq: 'airqualityforecast',
	sr: 'sunrise',
	ma: 'metalerts',
};

/** The path of the JSON file of a recorded response by its name, such as lf-status. */
export function fixtureFile(name: string): string {
	const folder = fixtureFolders[name.split('-')[0] ?? ''];
	expect(folder, `a folder of test/fixtures for ${name}`).toBeDefined();
	return `test/fixtures/${folder as string}/${name}.json`;
}

/** The body of a recorded response as it is stored, uncompressed. */
export function fixtureBytes(name: string): Buffer {
	return readFileSync(repoFile(fixtureFile(name)));
}

/** The body of a recorded response, parsed. */
export function fixtureJson(name: string): unknown {
	return JSON.parse(fixtureBytes(name).toString('utf8'));
}

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

/**
 * A recorded answer: the body of the file with the status and headers of its .meta.json. The body
 * is gzip-compressed when the recorded content-encoding is gzip, and content-length is the size sent.
 */
export function recordedAnswer(name: string): Answer {
	const path = fixtureFile(name);
	const meta = JSON.parse(readFileSync(repoFile(path.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const headers: Record<string, string> = {};
	for (const [header, value] of Object.entries(meta.response.headers)) {
		headers[header.toLowerCase()] = value;
	}
	const plain = fixtureBytes(name);
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/**
 * The described answer of criterion 3: status 200, only content-type application/json,
 * content-encoding br and content-length, and the body of lf-compact-bergen.json as stored.
 */
export function brotliLabelledAnswer(): Answer {
	const body = fixtureBytes('lf-compact-bergen');
	return {
		statusCode: 200,
		headers: {
			'content-type': 'application/json',
			'content-encoding': 'br',
			'content-length': String(body.length),
		},
		body,
	};
}

// The settings of an input item, as a scenario writes them

/**
 * The settings of a text such as Latitude 59.9139, Longitude 10.7522 or Language "en", County "46":
 * parts separated by a comma, each a display name followed by a value, quoted or not.
 */
export function settingsOf(text: string): Setting[] {
	return text.split(',').map((part) => {
		const match = /^\s*([A-Z][A-Za-z ]*?) (?:"([^"]*)"|(\S+))\s*$/.exec(part);
		expect(match, `a setting in ${part}`).not.toBeNull();
		const found = match as RegExpExecArray;
		return [found[1] as string, (found[2] ?? found[3]) as string];
	});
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
	// its value, or else by its name ignoring case. A multiOptions parameter gets the list of the one
	// value. A number parameter gets the number, any other parameter the text.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (property.type === 'options' || property.type === 'multiOptions') {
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
			const chosen = (matches[0] as Record<string, unknown>).value;
			value = property.type === 'multiOptions' ? [chosen] : chosen;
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

export interface NodeSetup {
	resource: string;
	operation: string;
	/** Simplified, Raw or Selected Fields. */
	output: string;
	/** The text of Fields, set when Output is Selected Fields. */
	fields?: string;
}

export interface RunSetup extends NodeSetup {
	/** One list of settings per input item, applied after Resource, Operation, Output and Fields. */
	items: Setting[][];
	/** Answers by position of the request. A request beyond them gets 404 with an empty body. */
	answers: Answer[];
	continueOnFail: boolean;
}

export interface RunResult {
	/** One entry per request, in the order sent. */
	sent: unknown[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

/** Runs execute once, with fresh static data, for the input items and answers given. */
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
		parameters.set('Output', setup.output);
		if (setup.fields !== undefined) {
			parameters.set('Fields', setup.fields);
		}
		// Air Quality uses Location Type Coordinates in every input item.
		if (setup.resource === 'Air Quality') {
			parameters.set('Location Type', 'Coordinates');
		}
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given);
		}
		return parameters;
	});
	expect(perItem.length, 'input items').toBeGreaterThan(0);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-97-node',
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
		result.sent.push(options);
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

/** The message of a failure: the message of an Error, else the failure as text. */
export function failureMessage(failure: unknown): string {
	return failure instanceof Error ? failure.message : String(failure);
}

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult, label: string): Item[] {
	if (result.failure !== undefined) {
		expect.fail(`${label}: execute threw ${failureText(result.failure)}`);
	}
	expect(result.items, `${label}: the node has not run`).toBeDefined();
	return result.items as Item[];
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

/** Expects exactly n requests. */
export function expectRequests(result: RunResult, count: number, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(count);
}

/**
 * What the first input item alone gives with Continue On Fail off: a run with fresh static data,
 * the same settings, only that item and the answer given. When it fails, one item
 * { error: message of the failure }. Otherwise the items it outputs.
 */
export async function firstItemAlone(setup: NodeSetup, first: Setting[], answer: Answer): Promise<Item[]> {
	const alone = await runNode({ ...setup, items: [first], answers: [answer], continueOnFail: false });
	if (alone.failure !== undefined) {
		return [{ json: { error: failureMessage(alone.failure) } }];
	}
	return outputItems(alone, 'the first input item alone');
}

/**
 * Expects the output items paired with input item 0 to come first, and to be what the first input
 * item alone gives: the same json in order, source.fetchedAt left out. Gives how many they are.
 */
export function expectFirstItemOutput(items: Item[], expected: Item[], label: string): number {
	const first = items.filter((item) => pairedIndex(item) === 0);
	expect(
		first.map((item) => comparable(item)),
		`${label}: the output items paired with input item 0`,
	).toStrictEqual(expected.map((item) => comparable(item)));
	items.slice(0, first.length).forEach((item, index) => {
		expect(pairedIndex(item), `${label}: output item ${index + 1} is paired with`).toBe(0);
	});
	return first.length;
}

/**
 * The simplified items of a recorded response: the items the node gives when it runs the second
 * input item alone, with Output Simplified, Continue On Fail off and that response as MET's answer.
 * The run must send one request, must not fail and must give the count given, with no error item.
 */
export async function simplifiedItemsOf(
	setup: NodeSetup,
	second: Setting[],
	name: string,
	count: number,
): Promise<Item[]> {
	const label = `the simplified items of ${name}`;
	const alone = await runNode({
		resource: setup.resource,
		operation: setup.operation,
		output: 'Simplified',
		items: [second],
		answers: [recordedAnswer(name)],
		continueOnFail: false,
	});
	expectRequests(alone, 1, label);
	const items = outputItems(alone, label);
	expect(items.length, `${label}: number of items`).toBe(count);
	for (const item of items) {
		expect(has(item.json, 'error'), `${label}: an item holds error`).toBe(false);
	}
	return items;
}

/** The output items after those of input item 0, which must number count and be paired with input item n. */
export function followingItems(items: Item[], skip: number, count: number, pairedWith: number, label: string): Item[] {
	const following = items.slice(skip);
	expect(following.length, `${label}: output items after those of input item 0`).toBe(count);
	following.forEach((item, index) => {
		expect(pairedIndex(item), `${label}: following item ${index + 1} is paired with`).toBe(pairedWith);
	});
	return following;
}

/** Expects the items to be the expected ones, in order, source.fetchedAt left out. */
export function expectSameItems(actual: Item[], expected: Item[], label: string): void {
	expect(actual.length, `${label}: number of items`).toBe(expected.length);
	actual.forEach((item, index) => {
		expect(comparable(item), `${label}: item ${index + 1}`).toStrictEqual(comparable(expected[index] as Item));
	});
}

/** Expects each item to have exactly the keys given, in any order, with source an object. */
export function expectExactKeys(items: Item[], keys: string[], label: string): void {
	items.forEach((item, index) => {
		expect(Object.keys(item.json).sort(), `${label}: the keys of item ${index + 1}`).toStrictEqual([...keys].sort());
		expect(isObject(item.json.source), `${label}: source of item ${index + 1} is an object`).toBe(true);
	});
}

// The rows of the scenarios

export interface SimplifiedRow {
	resource: string;
	operation: string;
	first: string;
	second: string;
	good: string;
	count: number;
}

/** The Examples of the Scenario Outline of criterion 1, as the issue gives them. */
export const simplifiedRows: SimplifiedRow[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221, Altitude 12',
		good: 'lf-compact-bergen',
		count: 83,
	},
	{
		resource: 'Nowcast',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221',
		good: 'nc-complete-bergen',
		count: 23,
	},
	{
		resource: 'Subseasonal Forecast',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221, Altitude 12',
		good: 'ss-complete-bergen',
		count: 26,
	},
	{
		resource: 'Ocean Forecast',
		operation: 'Get',
		first: 'Latitude 59.9, Longitude 4.5',
		second: 'Latitude 60.4, Longitude 4.5',
		good: 'of-complete-sea',
		count: 195,
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		first: 'Latitude 59.9139, Longitude 10.7522',
		second: 'Latitude 60.3913, Longitude 5.3221',
		good: 'aq-point-bergen',
		count: 57,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		first: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00"',
		second: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00"',
		good: 'sr-sun-bergen-winter',
		count: 4,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Moon Events',
		first: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00"',
		second: 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00"',
		good: 'sr-moon-bergen-winter',
		count: 4,
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		first: 'Language "en", County "46"',
		second: 'Language "en", Geographic Domain "marine"',
		good: 'ma-current-en-marine',
		count: 29,
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Examples',
		first: 'Language "no"',
		second: 'Language "en"',
		good: 'ma-example-en',
		count: 5,
	},
];

/** The two input items of criteria 2 and 3. */
export const forecastFirst = 'Latitude 59.9139, Longitude 10.7522';
export const forecastSecond = 'Latitude 60.3913, Longitude 5.3221, Altitude 12';
