// Test support for the ROA-104 acceptance tests. It is not a test file. See README.md in this
// directory. The node is found as in ROA-11 and run with a fake execution context, one input item,
// a usable credential, Continue On Fail off and MET's recorded answer served by the test. Nothing
// here reaches the network.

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

export type Json = Record<string, unknown>;

/** One setting of a scenario: a display name and the value as written (text, without quotes). */
export type Setting = [string, string];

/** A node as a scenario sets it up, before Output and Fields. */
export interface NodeSetup {
	resource: string;
	operation: string;
	settings: Setting[];
}

/** The recorded responses the issue names. */
export const recordings = {
	forecast: 'test/fixtures/locationforecast/lf-compact-bergen.json',
	airQuality: 'test/fixtures/airqualityforecast/aq-point-bergen.json',
	tide: 'test/fixtures/tidalwater/tw-harbor-oslo.txt',
};

/** The node of scenario 1. */
export const forecastNode: NodeSetup = {
	resource: 'Forecast',
	operation: 'Get',
	settings: [
		['Latitude', '60.3913'],
		['Longitude', '5.3221'],
		['Altitude', '12'],
		['Detail', 'Compact'],
	],
};

/** The node of the Air Quality row of scenario 2. */
export const airQualityNode: NodeSetup = {
	resource: 'Air Quality',
	operation: 'Get',
	settings: [
		['Location Type', 'Coordinates'],
		['Latitude', '60.3913'],
		['Longitude', '5.3221'],
		['Area Class', 'Basic Statistical Unit'],
	],
};

/** The node of the Tide row of scenario 2. */
export const tideNode: NodeSetup = {
	resource: 'Tide',
	operation: 'Get',
	settings: [['Harbour', 'oslo']],
};

/** The names of a list as the issue writes it: `"a"`, `"a" and "b"` or `"a", "b" and "c"`. */
export function namesOf(text: string): string[] {
	const parts = text.trim().split(/, | and /);
	return parts.map((part) => {
		const match = /^"([^"]+)"$/.exec(part.trim());
		expect(match, `the name ${part} in ${text}`).not.toBeNull();
		return (match as RegExpExecArray)[1] as string;
	});
}

/**
 * The settings as the issue writes them: `Latitude 60.3913, Longitude 5.3221 and Detail "Compact"`.
 * Each is a display name and a value, quoted or a number.
 */
export function settingsOf(text: string): Setting[] {
	const parts = text.trim().split(/, | and /);
	return parts.map((part) => {
		const match = /^(.+?) (?:"([^"]*)"|(-?\d+(?:\.\d+)?))$/.exec(part.trim());
		expect(match, `the setting ${part} in ${text}`).not.toBeNull();
		const found = match as RegExpExecArray;
		return [found[1] as string, (found[2] ?? found[3]) as string];
	});
}

// The recorded answer

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

/**
 * MET answers with a recorded file `<dir>/<name>.<ext>`: its body with the status and headers of
 * `<dir>/<name>.meta.json`, gzip-compressed when the recorded content-encoding is gzip, with
 * content-length set to the bytes sent.
 */
export function recordedAnswer(file: string): Answer {
	const metaFile = file.replace(/\.[^./]+$/, '.meta.json');
	expect(metaFile, `the recording ${file} has a .meta.json`).not.toBe(file);
	const meta = JSON.parse(readFileSync(repoFile(metaFile), 'utf8')) as {
		response: { status: number; headers: Record<string, string> };
	};
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// Parameters of the node

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The parameter values of the input item, keyed by parameter name.
class ItemParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	value(name: string, depth = 0): unknown {
		if (Object.prototype.hasOwnProperty.call(this.values, name)) {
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

	// An options parameter gets the option with this name, or else with this value. A number
	// parameter gets its number, any other the text. Fields gets the list as fieldsValue says.
	set(displayName: string, given: string | string[]): void {
		const { property, collection } = this.find(displayName);
		let value: unknown = given;
		if (Array.isArray(given)) {
			value = fieldsValue(property, given);
		} else if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			let matches = options.filter((option) => option.name === given);
			if (matches.length === 0) {
				matches = options.filter((option) => option.value === given);
			}
			expect(matches.length, `options of ${displayName} named ${given}`).toBe(1);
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
			const option = options.find((candidate) => candidate.value === name) ?? options.find((candidate) => candidate.name === name);
			expect(option, `Fields offers ${name}`).toBeDefined();
			return (option as Record<string, unknown>).value;
		});
	}
	expect.fail(`Fields is of type ${String(property.type)}, not string or multiOptions`);
}

// Running the node

/**
 * Runs execute once for one input item with the node set up as given, then Output and, with
 * Output Selected Fields, Fields. MET answers the first request with the recorded file, any later
 * one with 404 and an empty body. Gives the json of every item of every output, in order. Fails
 * when execute throws.
 */
export async function runNode(setup: NodeSetup, output: string, fields: string[] | undefined, recording: string): Promise<Json[]> {
	vi.useRealTimers();
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.set('Resource', setup.resource);
	parameters.set('Operation', setup.operation);
	for (const [displayName, given] of setup.settings) {
		parameters.set(displayName, given);
	}
	parameters.set('Output', output);
	if (fields !== undefined) {
		parameters.set('Fields', fields);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-104-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const answer = recordedAnswer(recording);
	let requests = 0;

	// The first request gets the recording, any later one 404 with an empty body.
	const send = async (): Promise<unknown> => {
		requests += 1;
		const given = requests === 1 ? answer : { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
		getNodeParameter: (parameter: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(parameter, rest);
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

	let result: unknown;
	try {
		result = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		const message = failure instanceof Error ? failure.message : String(failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(Array.isArray(result), 'execute gives a list of outputs').toBe(true);
	const items = (result as unknown[]).flatMap((branch) => {
		expect(Array.isArray(branch), 'each output is a list of items').toBe(true);
		return branch as Array<{ json?: unknown }>;
	});
	return items.map((item, index) => {
		expect(isObject(item) && isObject(item.json), `item ${index + 1} has a json object`).toBe(true);
		return item.json as Json;
	});
}

// Reading the items

function sorted(names: readonly string[]): string[] {
	return [...names].sort();
}

// Entries sorted by name, so that units compare whatever the order of their entries.
function sortedEntries(value: unknown): Array<[string, unknown]> {
	return Object.entries(value as Json).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The item has exactly the keys given, in any order, and its source is an object. */
export function expectKeys(json: Json, keys: readonly string[], label: string): void {
	expect(sorted(Object.keys(json)), `${label}: keys`).toStrictEqual(sorted(keys));
	expect(isObject(json.source), `${label}: source is an object`).toBe(true);
}

/** The item's units is an object with exactly the entries given, in any order. */
export function expectUnits(json: Json, units: Json, label: string): void {
	expect(isObject(json.units), `${label}: units is an object`).toBe(true);
	expect(JSON.parse(JSON.stringify(sortedEntries(json.units))), `${label}: units`).toStrictEqual(
		JSON.parse(JSON.stringify(sortedEntries(units))),
	);
}

/** No item has the key given. */
export function expectNoKey(items: Json[], key: string, label: string): void {
	expect(items.length, `${label}: items`).toBeGreaterThan(0);
	items.forEach((json, index) => {
		expect(Object.keys(json), `${label}: keys of item ${index + 1}`).not.toContain(key);
	});
}

/** The first item, the last item or every item, as a step names them: the first, the last or every. */
export function itemsNamed(items: Json[], which: string): Array<{ json: Json; label: string }> {
	expect(items.length, 'items').toBeGreaterThan(0);
	if (which === 'the first') {
		return [{ json: items[0] as Json, label: 'the first item' }];
	}
	if (which === 'the last') {
		return [{ json: items[items.length - 1] as Json, label: 'the last item' }];
	}
	expect(which, 'the first, the last or every').toBe('every');
	return items.map((json, index) => ({ json, label: `item ${index + 1}` }));
}
