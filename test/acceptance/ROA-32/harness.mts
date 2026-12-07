// Test support for the ROA-32 acceptance tests. It is not a test file. See README.md in this
// directory. The node is found as in ROA-11 and run with a fake execution context, one or more
// input items, a usable credential and MET's answers served by position. Nothing here reaches the
// network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

/** An answer as the fake HTTP helper gives it. */
export interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

export type Item = { json: Record<string, unknown>; pairedItem?: unknown };

/** One setting: a parameter by display name and its value as written. Fields takes a list. */
export type Setting = [displayName: string, value: string | string[]];

export interface RunSetup {
	resource: string;
	operation: string;
	output: string;
	/** The names given for Fields, set only when Output is Selected Fields. */
	fields?: string[];
	/** One list of settings per input item, applied after Resource, Operation and Output. */
	items: Setting[][];
	/** Answers by position of the request. A request beyond them gets 404 with an empty body. */
	answers: Answer[];
	continueOnFail: boolean;
}

export interface RunResult {
	/** The number of requests sent. */
	requests: number;
	/** Every item of every output, in order, when execute resolved. */
	items?: Item[];
	/** What execute threw, if it threw. */
	failure?: unknown;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

/**
 * The settings of an input as the issue writes it, such as `Latitude 60.3913, Longitude 5.3221,
 * Date "2026-12-05", Offset "+01:00"`. A quoted value or a number is set as its text.
 */
export function parseInput(text: string): Setting[] {
	const parts = text.split(/, | and (?=[A-Z])/);
	return parts.map((part) => {
		const match = /^([A-Z][A-Za-z ]*?) (?:"([^"]*)"|(-?\d+(?:\.\d+)?))$/.exec(part.trim());
		expect(match, `the input part ${part} of ${text}`).not.toBeNull();
		const [, name, quoted, number] = match as RegExpExecArray;
		return [name as string, (quoted ?? number) as string];
	});
}

// Recorded responses and answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
	body_file?: string;
}

function fixtureDir(name: string): string {
	for (const dir of readdirSync(repoFile('test/fixtures'), { withFileTypes: true })) {
		if (dir.isDirectory() && existsSync(repoFile(`test/fixtures/${dir.name}/${name}.meta.json`))) {
			return `test/fixtures/${dir.name}`;
		}
	}
	throw new Error(`No recorded response named ${name} under test/fixtures/`);
}

function metaOf(name: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(`${fixtureDir(name)}/${name}.meta.json`), 'utf8')) as FixtureMeta;
}

/** The body file of a recorded response, given by name such as lf-compact-bergen. */
export function recordedBody(name: string): Buffer {
	const meta = metaOf(name);
	const file = meta.body_file ?? `${name}.json`;
	return readFileSync(repoFile(`${fixtureDir(name)}/${file}`));
}

export function parsedRecording(name: string): unknown {
	return JSON.parse(recordedBody(name).toString('utf8')) as unknown;
}

/**
 * A body with the recorded status and headers of a response. It is gzip-compressed when the
 * recorded content-encoding says gzip, and content-length is set to the bytes sent.
 */
export function withRecordedHeaders(name: string, plain: Buffer): Answer {
	const meta = metaOf(name);
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

/** MET answers with the recorded response: its body file, status and headers. */
export function recordedAnswer(name: string): Answer {
	return withRecordedHeaders(name, recordedBody(name));
}

/** A described answer: the status, Content-Type and body, with content-length, uncompressed. */
export function describedAnswer(status: number, contentType: string, text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode: status,
		headers: { 'content-type': contentType, 'content-length': String(body.length) },
		body,
	};
}

/** A failing answer as the issue writes it: a recorded response or a described status. */
export function answerFromText(text: string): Answer {
	const recorded = /^the recorded response ([\w-]+)$/.exec(text);
	if (recorded !== null) {
		return recordedAnswer(recorded[1] as string);
	}
	const described = /^status (\d{3}), Content-Type "([^"]+)", body "([^"]*)"$/.exec(text);
	expect(described, `the answer ${text}`).not.toBeNull();
	const [, status, contentType, body] = described as RegExpExecArray;
	return describedAnswer(Number(status), contentType as string, body as string);
}

// Parameters of the node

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
	// its value, or else by its name ignoring case. A number parameter gets its number, any other
	// the text. Fields is set as fieldsValue says.
	set(displayName: string, given: string | string[]): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (Array.isArray(given)) {
			value = fieldsValue(property, given);
		} else if (property.type === 'options') {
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

/**
 * The value Fields gets for the names, in the form the parameter offers: a `string` parameter
 * gets the names joined by a comma and a space; a `string` parameter with
 * `typeOptions.multipleValues` gets the list of names; a `multiOptions` parameter gets the list
 * of the values of the options whose value, or else name, is each name.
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
			const option = options.find((candidate) => candidate.value === name) ?? options.find((candidate) => candidate.name === name);
			expect(option, `Fields offers ${name}`).toBeDefined();
			return (option as Record<string, unknown>).value;
		});
	}
	expect.fail(`Fields is of type ${String(property.type)}, not string or multiOptions`);
}

/** The Output parameter shown for the resource and operation: its option names and default. */
export async function outputParameter(
	resource: string,
	operation: string,
): Promise<{ names: unknown[]; defaultName: unknown }> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.set('Resource', resource);
	parameters.set('Operation', operation);
	const { property, collection } = parameters.find('Output');
	expect(collection, 'Output is a parameter of its own, not inside a collection').toBeUndefined();
	expect(property.type, 'type of Output').toBe('options');
	expect(Array.isArray(property.options), 'Output has options').toBe(true);
	const options = property.options as Array<Record<string, unknown>>;
	const chosen = options.filter((option) => option.value === property.default);
	return {
		names: options.map((option) => option.name),
		defaultName: chosen.length === 1 ? (chosen[0] as Record<string, unknown>).name : undefined,
	};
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
		parameters.set('Output', setup.output);
		for (const [displayName, given] of settings) {
			parameters.set(displayName, given);
		}
		if (setup.fields !== undefined) {
			parameters.set('Fields', setup.fields);
		}
		return parameters;
	});
	expect(perItem.length, 'input items').toBeGreaterThan(0);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-32-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: RunResult = { requests: 0 };

	const send = async (): Promise<unknown> => {
		const position = result.requests;
		result.requests += 1;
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
			httpRequest: async () => send(),
			httpRequestWithAuthentication: async () => send(),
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
		const branches = output as unknown[];
		for (const branch of branches) {
			expect(Array.isArray(branch), 'each output is a list of items').toBe(true);
		}
		result.items = branches.flatMap((branch) => branch as Item[]);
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

/** The json of each item, checked to be an object. */
export function itemJson(items: Item[]): Array<Record<string, unknown>> {
	return items.map((item, index) => {
		expect(isObject(item) && isObject(item.json), `item ${index + 1} has a json object`).toBe(true);
		return item.json;
	});
}

/** The input error execute threw: a NodeOperationError that is not a NodeApiError. */
export function inputError(result: RunResult): NodeOperationError {
	expect(result.failure, 'execute threw').toBeInstanceOf(NodeOperationError);
	expect(result.failure instanceof NodeApiError, 'the error is no API error').toBe(false);
	return result.failure as NodeOperationError;
}

/** The input item an output item is paired with: n, { item: n } or a list of exactly one { item: n }. */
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

export { isObject };
