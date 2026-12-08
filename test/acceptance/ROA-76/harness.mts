// Test support for the ROA-76 acceptance tests. It is not a test file. See README.md in this
// directory. The node is found as in ROA-11 and run with a fake execution context, one input item,
// a usable credential, Output Selected Fields and MET's recorded answer served by the test. Nothing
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

/** The note that goes with the derived fields (R-OUT-06). */
export const theNote =
	'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.';

/** The keys of a source that names no derived field. */
export const plainSourceKeys = [
	'fetchedAt',
	'revalidatedAt',
	'expires',
	'lastModified',
	'fromStore',
	'product',
	'attribution',
	'licenceUrl',
];

/** The keys of a source that names a derived field. */
export const derivedSourceKeys = [...plainSourceKeys, 'derived', 'derivedNote'];

export type OperationName = 'Sun' | 'Moon' | 'Ocean';

interface Operation {
	resource: string;
	operation: string;
	settings: Array<[string, string]>;
	recording: string;
}

const place: Array<[string, string]> = [
	['Latitude', '60.3913'],
	['Longitude', '5.3221'],
	['Date', '2026-12-04'],
	['Offset', '+01:00'],
];

/** The operations as the issue names them, with their settings and recordings. */
export const operations: Record<OperationName, Operation> = {
	Sun: {
		resource: 'Sun and Moon',
		operation: 'Get Sun Events',
		settings: place,
		recording: 'test/fixtures/sunrise/sr-sun-bergen-winter',
	},
	Moon: {
		resource: 'Sun and Moon',
		operation: 'Get Moon Events',
		settings: place,
		recording: 'test/fixtures/sunrise/sr-moon-bergen-winter',
	},
	Ocean: {
		resource: 'Ocean Forecast',
		operation: 'Get',
		settings: [
			['Latitude', '60.4'],
			['Longitude', '4.5'],
		],
		recording: 'test/fixtures/oceanforecast/of-complete-sea',
	},
};

export function operationNamed(name: string): OperationName {
	expect(Object.keys(operations), `the operation ${name}`).toContain(name);
	return name as OperationName;
}

/** The names of a list as the issue writes it: `"a"`, `"a" and "b"` or `"a", "b" and "c"`. */
export function namesOf(text: string): string[] {
	const parts = text.trim().split(/, | and /);
	return parts.map((part) => {
		const match = /^"([^"]+)"$/.exec(part.trim());
		expect(match, `the name ${part} in ${text}`).not.toBeNull();
		return (match as RegExpExecArray)[1] as string;
	});
}

/** One row of a scenario of the issue. */
export interface Row {
	operation: OperationName;
	fields: string[];
	count: number;
	keys: string[];
	derived?: string[];
}

/** The rows of scenario 1 (criterion 1). */
export const keepsNoDerivedField: Row[] = [
	{ operation: 'Sun', fields: ['event', 'time'], count: 4, keys: ['event', 'time', 'source'] },
	{ operation: 'Moon', fields: ['event', 'time'], count: 4, keys: ['event', 'time', 'source'] },
	{ operation: 'Ocean', fields: ['sea_water_temperature'], count: 195, keys: ['sea_water_temperature', 'source'] },
];

/** The rows of scenario 2 (criterion 2). */
export const keepsDerivedField: Row[] = [
	{ operation: 'Sun', fields: ['event', 'timeUtc'], count: 4, keys: ['event', 'timeUtc', 'source'], derived: ['timeUtc'] },
	{ operation: 'Moon', fields: ['event', 'timeUtc'], count: 4, keys: ['event', 'timeUtc', 'source'], derived: ['timeUtc'] },
	{
		operation: 'Ocean',
		fields: ['sea_water_temperature', 'snapped'],
		count: 195,
		keys: ['sea_water_temperature', 'snapped', 'source'],
		derived: ['snapped'],
	},
];

// The recorded answer

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

/**
 * MET answers with its recording: the body of `<recording>.json` with the status and headers of
 * `<recording>.meta.json`, gzip-compressed as recorded, with content-length set to the bytes sent.
 */
function recordedAnswer(recording: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(`${recording}.meta.json`), 'utf8')) as {
		response: { status: number; headers: Record<string, string> };
	};
	const plain = readFileSync(repoFile(`${recording}.json`));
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

	// Resource, Operation and Output choose an option by its name. A number parameter gets its
	// number, any other the text. Fields gets the list as fieldsValue says.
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

export type Json = Record<string, unknown>;

/**
 * Runs execute once for one input item with the operation, Output Selected Fields and the Fields
 * given, MET answering the first request with the recording of the operation. Gives the json of
 * every item of every output, in order. Fails when execute throws.
 */
export async function runSelected(name: OperationName, fields: string[]): Promise<Json[]> {
	vi.useRealTimers();
	const setup = operations[name];
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);

	const parameters = new ItemParameters(properties as NodeProperty[]);
	parameters.set('Resource', setup.resource);
	parameters.set('Operation', setup.operation);
	parameters.set('Output', 'Selected Fields');
	for (const [displayName, given] of setup.settings) {
		parameters.set(displayName, given);
	}
	parameters.set('Fields', fields);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-76-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const answer = recordedAnswer(setup.recording);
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

	let output: unknown;
	try {
		output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		const message = failure instanceof Error ? failure.message : String(failure);
		expect.fail(`execute threw: ${message}`);
	}
	expect(Array.isArray(output), 'execute gives a list of outputs').toBe(true);
	const items = (output as unknown[]).flatMap((branch) => {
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

/**
 * The node outputs `count` items, each with exactly the keys given, in any order, and the values
 * the issue gives for the row.
 */
export function expectItems(items: Json[], row: Pick<Row, 'operation' | 'fields' | 'count' | 'keys'>, label: string): void {
	expect(items.length, `${label}: items`).toBe(row.count);
	items.forEach((json, index) => {
		expect(sorted(Object.keys(json)), `${label}: keys of item ${index + 1}`).toStrictEqual(sorted(row.keys));
		expect(isObject(json.source), `${label}: source of item ${index + 1} is an object`).toBe(true);
	});
	expectValues(items, row, label);
}

const sunEvents = [
	['sunrise', '2026-12-04T09:22+01:00'],
	['sunset', '2026-12-04T15:34+01:00'],
	['solarnoon', '2026-12-04T12:28+01:00'],
	['solarmidnight', '2026-12-04T00:28+01:00'],
];

const moonEvents = [
	['moonrise', '2026-12-04T03:56+01:00'],
	['moonset', '2026-12-04T13:26+01:00'],
	['high_moon', '2026-12-04T08:50+01:00'],
	['low_moon', '2026-12-04T21:12+01:00'],
];

const firstTimeUtc: Record<string, string> = { Sun: '2026-12-04T08:22:00Z', Moon: '2026-12-04T02:56:00Z' };

// The values the issue gives below each scenario, for the fields the row keeps.
function expectValues(items: Json[], row: Pick<Row, 'operation' | 'fields'>, label: string): void {
	if (row.operation === 'Ocean') {
		expect(items[0]?.sea_water_temperature, `${label}: sea_water_temperature of the first item`).toBe(9.4);
		expect(items[items.length - 1]?.sea_water_temperature, `${label}: sea_water_temperature of the last item`).toBe(9.6);
		if (row.fields.includes('snapped')) {
			items.forEach((json, index) => {
				expect(json.snapped, `${label}: snapped of item ${index + 1}`).toBe(true);
			});
		}
		return;
	}
	const events = row.operation === 'Sun' ? sunEvents : moonEvents;
	expect(
		items.map((json) => json.event),
		`${label}: the events in order`,
	).toStrictEqual(events.map(([event]) => event));
	if (row.fields.includes('time')) {
		expect(
			items.map((json) => json.time),
			`${label}: the times in order`,
		).toStrictEqual(events.map(([, time]) => time));
	}
	if (row.fields.includes('timeUtc')) {
		expect(items[0]?.timeUtc, `${label}: timeUtc of the first item`).toBe(firstTimeUtc[row.operation]);
	}
}

/** The source of every item holds exactly the keys given, in any order. */
export function expectSourceKeys(items: Json[], keys: readonly string[], label: string): void {
	expect(items.length, `${label}: items`).toBeGreaterThan(0);
	items.forEach((json, index) => {
		const source = json.source;
		expect(isObject(source), `${label}: source of item ${index + 1} is an object`).toBe(true);
		expect(sorted(Object.keys(source as Json)), `${label}: keys of the source of item ${index + 1}`).toStrictEqual(
			sorted(keys),
		);
	});
}

/** The source of every item has derived exactly the list given and derivedNote the note. */
export function expectDerived(items: Json[], derived: readonly string[], label: string): void {
	expect(items.length, `${label}: items`).toBeGreaterThan(0);
	items.forEach((json, index) => {
		const source = json.source as Json;
		expect(source.derived, `${label}: source.derived of item ${index + 1}`).toStrictEqual([...derived]);
		expect(source.derivedNote, `${label}: source.derivedNote of item ${index + 1}`).toBe(theNote);
	});
}
