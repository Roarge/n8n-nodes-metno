// Runs the MET Norway Weather node for one input item on each of the nine JSON operations of
// ROA-78, with a usable credential and MET's answers served by the test. Used by
// not-json.steps.mts and before-change.test.mts. See README.md in this directory. It is not a test
// file. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, loadWeatherNode, repoFile, type NodeProperty } from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';

export const unreadableMessage = 'MET Norway sent a response that could not be read';
export const unreadableCause = 'temporarily-unavailable';

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

/** One setting: a parameter by display name and its value as written. */
export type Setting = [displayName: string, value: string];

// The operations and their settings, as the table of the issue gives them.

export interface Operation {
	resource: string;
	operation: string;
	settings: Setting[];
	/** Fields when Output is Selected Fields, where the issue gives one. */
	fields?: string;
	/** The recording of criterion 4 and the number of items it gives. */
	recording: string;
	count: number;
}

const bergen: Setting[] = [
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
];

export const operations: Operation[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		settings: [...bergen, ['Altitude', '12'], ['Detail', 'Compact']],
		fields: 'air_temperature',
		recording: 'locationforecast/lf-compact-bergen.json',
		count: 83,
	},
	{
		resource: 'Nowcast',
		operation: 'Get',
		settings: [...bergen],
		recording: 'nowcast/nc-complete-bergen.json',
		count: 23,
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		settings: [
			['Language', 'en'],
			['Geographic Domain', 'marine'],
		],
		fields: 'area',
		recording: 'metalerts/ma-current-en-marine.json',
		count: 29,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		settings: [...bergen, ['Date', '2026-12-04'], ['Offset', '+01:00']],
		recording: 'sunrise/sr-sun-bergen-winter.json',
		count: 4,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Moon Events',
		settings: [...bergen, ['Date', '2026-12-04'], ['Offset', '+01:00']],
		recording: 'sunrise/sr-moon-bergen-winter.json',
		count: 4,
	},
	{
		resource: 'Ocean Forecast',
		operation: 'Get',
		settings: [
			['Latitude', '60.4'],
			['Longitude', '4.5'],
		],
		recording: 'oceanforecast/of-complete-sea.json',
		count: 195,
	},
	{
		resource: 'Air Quality',
		operation: 'Get',
		settings: [['Location Type', 'Coordinates'], ...bergen],
		recording: 'airqualityforecast/aq-point-bergen.json',
		count: 57,
	},
	{
		resource: 'Subseasonal Forecast',
		operation: 'Get',
		settings: [...bergen, ['Altitude', '12']],
		recording: 'subseasonal/ss-complete-bergen.json',
		count: 26,
	},
	{
		resource: 'Text Forecast',
		operation: 'Get',
		settings: [['Forecast Type', 'Land Overview']],
		recording: 'textforecast/tf-landoverview.json',
		count: 36,
	},
];

/** The operation of the table with this resource and operation. */
export function operationOf(resource: string, operation: string): Operation {
	const found = operations.find((entry) => entry.resource === resource && entry.operation === operation);
	expect(found, `the table of the issue has ${resource} ${operation}`).toBeDefined();
	return found as Operation;
}

export interface OutputRow {
	resource: string;
	operation: string;
	output: string;
	contentType: string;
	body: string;
}

/** The rows of the Scenario Outline of criterion 2, as the issue gives them. */
export const outputRows: OutputRow[] = [
	{
		resource: 'Forecast',
		operation: 'Get',
		output: 'Raw',
		contentType: 'text/plain;charset=UTF-8',
		body: 'not json',
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		output: 'Raw',
		contentType: 'application/xml',
		body: 'not xml at all',
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		output: 'Selected Fields',
		contentType: 'text/plain;charset=UTF-8',
		body: 'not json',
	},
	{
		resource: 'Forecast',
		operation: 'Get',
		output: 'Selected Fields',
		contentType: 'application/xml',
		body: 'not xml at all',
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		output: 'Raw',
		contentType: 'text/plain;charset=UTF-8',
		body: 'not json',
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		output: 'Raw',
		contentType: 'application/xml',
		body: 'not xml at all',
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		output: 'Selected Fields',
		contentType: 'text/plain;charset=UTF-8',
		body: 'not json',
	},
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		output: 'Selected Fields',
		contentType: 'application/xml',
		body: 'not xml at all',
	},
];

// Answers

/**
 * A body that is not JSON: status 200, only content-type and content-length, the body as plain
 * UTF-8 bytes, uncompressed.
 */
export function notJsonAnswer(contentType: string, body: string): Answer {
	const bytes = Buffer.from(body, 'utf8');
	return {
		statusCode: 200,
		headers: {
			'content-type': contentType,
			'content-length': String(bytes.length),
		},
		body: bytes,
	};
}

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

/** The path of a recording below the repository, with or without test/fixtures/ in front. */
function fixturePath(file: string): string {
	return file.startsWith('test/fixtures/') ? file : `test/fixtures/${file}`;
}

/**
 * A recorded answer: the body of the file with the status and headers of its .meta.json. The
 * body is gzip-compressed when the recorded content-encoding is gzip, and content-length is set to
 * the size sent.
 */
export function recordedAnswer(file: string): Answer {
	const path = fixturePath(file);
	const meta = JSON.parse(readFileSync(repoFile(path.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(path));
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// The clock

/** Sets the clock: vitest's fake Date at this instant, timers left real. */
export function setClock(at: string): void {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(at));
}

/** Gives the real clock back. */
export function releaseClock(): void {
	vi.useRealTimers();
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
	find(displayName: string): {
		property: NodeProperty;
		collection?: NodeProperty;
	} {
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
	// parameter its number. A multiOptions parameter gets the list of the one value.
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
			this.values[collectionName] = {
				...(isObject(current) ? current : {}),
				[name]: value,
			};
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

export interface RunSetup {
	resource: string;
	operation: string;
	output: string;
	/** The answer to the first request. A request beyond it gets 404 with an empty body. */
	answer: Answer;
	continueOnFail: boolean;
	/** The node's static data as JSON text, as kept from the run before. '{}' for a fresh node. */
	staticData: string;
}

export interface RunResult {
	/** One entry per request, in the order sent. */
	sent: unknown[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
	/** The node's static data as JSON text after the run, failed or not. */
	staticData: string;
}

/** Runs execute once for one input item with the settings of the operation's row of the table. */
export async function runNode(setup: RunSetup): Promise<RunResult> {
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const row = operationOf(setup.resource, setup.operation);
	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.set('Resource', setup.resource);
	parameters.set('Operation', setup.operation);
	parameters.set('Output', setup.output);
	if (setup.output === 'Selected Fields') {
		expect(row.fields, `Fields for ${setup.resource} ${setup.operation}`).toBeDefined();
		parameters.set('Fields', row.fields as string);
	}
	for (const [displayName, given] of row.settings) {
		parameters.set(displayName, given);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-78-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: {
			[credential.name]: { id: '1', name: 'MET Norway Weather API account' },
		},
	};
	const staticData: Record<string, Record<string, unknown>> = {
		node: JSON.parse(setup.staticData) as Record<string, unknown>,
	};
	const result: RunResult = { sent: [], staticData: setup.staticData };

	const send = async (options: unknown): Promise<unknown> => {
		const position = result.sent.length;
		result.sent.push(options);
		const answer = position === 0 ? setup.answer : { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
				data.map((entry) => ({
					...(entry as object),
					pairedItem: extra.itemData,
				})),
		},
	};

	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	}
	result.staticData = JSON.stringify(staticData.node ?? {});
	return result;
}

// Reading the result

function failureText(failure: unknown): string {
	if (failure === undefined) {
		return 'no error';
	}
	if (failure instanceof Error) {
		return `${failure.constructor.name}: ${failure.message}`;
	}
	return String(failure);
}

/** Expects exactly n requests. */
export function expectRequests(result: RunResult, count: number, label: string): void {
	expect(result.sent.length, `${label}: requests sent`).toBe(count);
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
 * Expects the unreadable answer with Continue On Fail off: execute threw a NodeApiError with
 * failure cause temporarily-unavailable and the message of R-ER-09.
 */
export function expectUnreadable(result: RunResult, label: string): void {
	expect(
		result.failure instanceof NodeApiError,
		`${label}: execute throws an API error, not ${failureText(result.failure)}, items: ${JSON.stringify(result.items)?.slice(0, 200)}`,
	).toBe(true);
	const error = result.failure as NodeApiError & {
		failure?: { cause?: unknown };
	};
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

/** Expects exactly one output item, { error: unreadable message }, paired with input item 0. */
export function expectUnreadableItem(result: RunResult, label: string): void {
	const items = outputItems(result, label);
	expect(items.length, `${label}: output items`).toBe(1);
	expect((items[0] as Item).json, `${label}: the output item`).toStrictEqual({
		error: unreadableMessage,
	});
	expect(pairedIndex(items[0] as Item), `${label}: the output item is paired with`).toBe(0);
}

/** Expects execute to resolve with exactly n items over all outputs. */
export function expectItemCount(result: RunResult, count: number, label: string): void {
	expect(outputItems(result, label).length, `${label}: output items`).toBe(count);
}
