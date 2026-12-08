// Reads the parameters of the MET Norway Weather node and runs it for one input item, with a
// usable credential and MET's answer served by the test. Used by operations.steps.mts and the
// unit tests of this directory. See README.md in this directory. Nothing here reaches the network.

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
const metOrigin = 'https://api.met.no/weatherapi';

/** One setting of the input item: a parameter by display name and its value as text. */
export type Setting = [displayName: string, value: string];

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export interface RunResult {
	/** The URL of each request, in the order sent. */
	sent: string[];
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

// The rows of the scenarios, as the issue gives them.

export const optionRows = [
	{ resource: 'Weather Alert', operation: 'Get Many', value: 'getAll', action: 'Get many current weather alerts' },
	{ resource: 'Sun and Moon', operation: 'Get Sun Events', value: 'getSunEvents', action: 'Get sun events for a location and date' },
	{ resource: 'Sun and Moon', operation: 'Get Moon Events', value: 'getMoonEvents', action: 'Get moon events for a location and date' },
	{ resource: 'Ocean Forecast', operation: 'Get', value: 'get', action: 'Get an ocean forecast for a point at sea' },
];

export const defaultRows = [
	{ resource: 'Weather Alert', value: 'getAll' },
	{ resource: 'Sun and Moon', value: 'getSunEvents' },
];

export const parameterRows = [
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		parameters:
			'Output, Include Geometry, Language, Event, Incident Name, Geographic Domain, County, Latitude, Longitude and Risk Matrix Colour',
	},
	{ resource: 'Sun and Moon', operation: 'Get Sun Events', parameters: 'Output, Latitude, Longitude, Date and Offset' },
	{ resource: 'Sun and Moon', operation: 'Get Moon Events', parameters: 'Output, Latitude, Longitude, Date and Offset' },
];

const sunMoonSettings = 'Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"';

export const requestRows = [
	{
		resource: 'Weather Alert',
		operation: 'Get Many',
		settings: 'Language "en" and Geographic Domain "marine"',
		answer: 'test/fixtures/metalerts/ma-current-en-marine.json',
		count: 29,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		settings: sunMoonSettings,
		answer: 'test/fixtures/sunrise/sr-sun-bergen-winter.json',
		count: 4,
	},
	{
		resource: 'Sun and Moon',
		operation: 'Get Moon Events',
		settings: sunMoonSettings,
		answer: 'test/fixtures/sunrise/sr-moon-bergen-winter.json',
		count: 4,
	},
];

// Reading texts of the scenarios

/**
 * A list as the issue writes it, such as `Output, Latitude, Longitude, Date and Offset`, as its
 * names.
 */
export function parseList(text: string): string[] {
	return text.split(/, | and /).map((name) => name.trim());
}

/**
 * Settings as the issue writes them, such as `Latitude 60.3913, Longitude 5.3221 and Date
 * "2026-12-04"`. A quoted value or a number is set as its text.
 */
export function parseSettings(text: string): Setting[] {
	return text.split(/, | and (?=[A-Z])/).map((part) => {
		const match = /^([A-Z][A-Za-z ]*?) (?:"([^"]*)"|(-?\d+(?:\.\d+)?))$/.exec(part.trim());
		expect(match, `the setting ${part} of ${text}`).not.toBeNull();
		const [, name, quoted, number] = match as RegExpExecArray;
		return [name as string, (quoted ?? number) as string];
	});
}

// Parameters of the node

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The top-level parameters of the node description. */
export async function nodeProperties(): Promise<NodeProperty[]> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

/** The parameter values of one input item, keyed by parameter name, as n8n holds them. */
export class Parameters {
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

	/** The display names of all top-level parameters shown for the values set so far. */
	shownNames(): string[] {
		return this.properties.filter((property) => this.isShown(property)).map((property) => String(property.displayName));
	}

	/** The one top-level parameter with this display name shown for the values set so far. */
	find(displayName: string): NodeProperty {
		const found = this.properties.filter((property) => property.displayName === displayName && this.isShown(property));
		expect(found.length, `parameters named ${displayName} shown for the values set so far`).toBe(1);
		return found[0] as NodeProperty;
	}

	/**
	 * Resource, Operation and Output choose the option with this name. Any other options parameter
	 * takes the option with this value, or else the one with this name in any letter case. A number
	 * parameter gets the number, any other parameter the text.
	 */
	set(displayName: string, given: string): void {
		const property = this.find(displayName);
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
		this.values[String(property.name)] = value;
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

/** The Operation parameter shown for the resource, which is chosen by its name. */
export async function operationParameter(resource: string): Promise<NodeProperty> {
	const parameters = new Parameters(await nodeProperties());
	parameters.set('Resource', resource);
	return parameters.find('Operation');
}

/** Expects the Operation parameter to offer exactly one option of this name, with this value and action. */
export function expectOption(operation: NodeProperty, name: string, value: string, action: string, label: string): void {
	expect(Array.isArray(operation.options), `${label}: the Operation parameter has options`).toBe(true);
	const matches = (operation.options as Array<Record<string, unknown>>).filter((option) => option.name === name);
	expect(matches.length, `${label}: options named ${name}`).toBe(1);
	const option = matches[0] as Record<string, unknown>;
	expect(option.value, `${label}: the value of ${name}`).toBe(value);
	expect(option.action, `${label}: the action of ${name}`).toBe(action);
}

/** The display names of the parameters shown for the resource and operation, without Resource and Operation. */
export async function shownParameters(resource: string, operation: string): Promise<string[]> {
	const parameters = new Parameters(await nodeProperties());
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	return parameters.shownNames().filter((name) => name !== 'Resource' && name !== 'Operation');
}

/** Expects the shown names to be exactly the names of the list, in any order. */
export function expectSameNames(shown: string[], list: string, label: string): void {
	expect([...shown].sort(), `${label}: the parameters shown`).toStrictEqual(parseList(list).sort());
}

// Answers and requests

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(jsonFile: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

/** The body of the recording with the status and headers of its .meta.json, gzip-compressed as recorded. */
export function recordedAnswer(jsonFile: string): Answer {
	const meta = metaOf(jsonFile);
	const plain = readFileSync(repoFile(jsonFile));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** The URL of a request: url, joined with baseURL when relative, then the entries of qs. */
export function requestUrl(options: Record<string, unknown>): string {
	let url = typeof options.url === 'string' ? options.url : '';
	const base = options.baseURL;
	if (typeof base === 'string' && base !== '' && !/^[a-z]+:\/\//i.test(url)) {
		url = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
	}
	const qs = options.qs;
	if (isObject(qs)) {
		const extra = Object.entries(qs)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (extra.length > 0) {
			url += (url.includes('?') ? '&' : '?') + extra.join('&');
		}
	}
	return url;
}

// A query name or value as MET reads it: a plus sign stands for a space, then percent escapes.
function decoded(text: string): string {
	return decodeURIComponent(text.replace(/\+/g, ' '));
}

/** The address of a URL before ? and its query pairs as decoded name=value texts, sorted. */
export function splitUrl(url: string): { address: string; query: string[] } {
	const [address = '', query = ''] = url.split('?');
	const pairs =
		query === ''
			? []
			: query.split('&').map((pair) => {
					const [name = '', value = ''] = pair.split('=');
					return `${decoded(name)}=${decoded(value)}`;
				});
	return { address, query: pairs.sort() };
}

/** Expects exactly one request, with the path and query of the recorded request of the file. */
export function expectRecordedRequest(sent: string[], jsonFile: string, label: string): void {
	expect(sent.length, `${label}: requests sent`).toBe(1);
	expect(splitUrl(sent[0] as string), `${label}: the request`).toStrictEqual(
		splitUrl(metOrigin + metaOf(jsonFile).request.path),
	);
}

// Running the node

/**
 * Runs execute once for one input item with Resource, Operation and Output Simplified, then the
 * settings, and the answer given for the first request. Any further request gets 404.
 */
export async function runNode(resource: string, operation: string, settings: Setting[], answer: Answer): Promise<RunResult> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');

	const parameters = new Parameters(await nodeProperties());
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	parameters.set('Output', 'Simplified');
	for (const [displayName, given] of settings) {
		parameters.set(displayName, given);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-75-node',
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
		result.sent.push(requestUrl(isObject(options) ? options : {}));
		const given = position === 0 ? answer : { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return { statusCode: given.statusCode, statusMessage: '', headers: { ...given.headers }, body: Buffer.from(given.body) };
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

	try {
		const output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
		expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
		result.items = (output as unknown[]).flatMap((branch) => (Array.isArray(branch) ? (branch as Item[]) : []));
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

/** The items of a run that resolved. Fails when execute threw. */
export function outputItems(result: RunResult, label: string): Item[] {
	if (result.failure !== undefined) {
		const message = result.failure instanceof Error ? result.failure.message : String(result.failure);
		expect.fail(`${label}: execute threw: ${message}`);
	}
	expect(result.items, `${label}: the node has not run`).toBeDefined();
	return result.items as Item[];
}
