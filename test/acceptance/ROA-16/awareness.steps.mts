// Step definitions for test/acceptance/ROA-16/awareness.feature (R-AL-05). See README.md in this
// directory.
//
// Every step of the feature is defined here, so a definition of the same text elsewhere does not
// apply. The node is found as in ROA-11 and run once, in the When step, with a fake execution
// context kept in state.roa16. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When, type DataTable } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';

// The five fields of R-AL-05, and which of them are numbers.
const levelFields = ['awarenessLevel', 'awarenessColour', 'awarenessLevelName'];
const typeFields = ['awarenessTypeId', 'awarenessTypeName'];
const numberFields = new Set(['awarenessLevel', 'awarenessTypeId']);

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
	parsed: Record<string, unknown>;
}

type Item = { json: Record<string, unknown> };

interface Roa16 {
	// Values as the scenario gives them, by display name, in the order they are set.
	settings: Array<[string, string]>;
	answer?: Answer;
	sent: number;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
	// The id of the item that a later step means.
	current?: string;
}

interface State {
	roa16?: Roa16;
}

function roa16Of(state: State): Roa16 {
	state.roa16 ??= { settings: [], sent: 0, ran: false };
	return state.roa16;
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

function recordedAnswer(jsonFile: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return {
		statusCode: meta.response.status,
		headers,
		body,
		parsed: JSON.parse(plain.toString('utf8')) as Record<string, unknown>,
	};
}

function plainAnswer(status: number, contentType: string, jsonFile: string): Answer {
	const plain = readFileSync(repoFile(jsonFile));
	return {
		statusCode: status,
		headers: { 'content-type': contentType, 'content-length': String(plain.length) },
		body: plain,
		parsed: JSON.parse(plain.toString('utf8')) as Record<string, unknown>,
	};
}

function answeredProperties(roa16: Roa16): Array<Record<string, unknown>> {
	expect(roa16.answer, 'MET has been given no answer').toBeDefined();
	const features = (roa16.answer as Answer).parsed.features;
	expect(Array.isArray(features), 'the answer has no features list').toBe(true);
	return (features as unknown[]).map((feature, index) => {
		expect(isObject(feature) && isObject(feature.properties), `feature ${index + 1} has properties`).toBe(true);
		return (feature as { properties: Record<string, unknown> }).properties;
	});
}

// Parameters of the node

// The parameter values of one item, by parameter name, as n8n holds them in the node.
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

	// Sets the one shown parameter with this display name, at the top level or as an option of a
	// shown parameter of type collection. Resource, Operation and Output choose an option by its
	// name. Any other options parameter chooses the option whose value is the text, or else whose
	// name is the text ignoring case.
	set(displayName: string, given: string): void {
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
		const { property, collection } = found[0] as { property: NodeProperty; collection?: NodeProperty };

		let value: unknown;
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
		} else if (property.type === 'string') {
			value = given;
		} else {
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

	all(): Record<string, unknown> {
		return { ...this.values };
	}
}

function nodeParameterValue(parameters: ItemParameters, path: string, rest: unknown[]): unknown {
	const [first, ...keys] = path.split('.');
	let current: unknown = parameters.value(first as string);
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

// Running the node

async function runNode(roa16: Roa16): Promise<void> {
	vi.useRealTimers();
	roa16.ran = true;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	const parameters = new ItemParameters(properties as NodeProperty[]);
	for (const [displayName, given] of roa16.settings) {
		parameters.set(displayName, given);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-16-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};

	const send = async (): Promise<unknown> => {
		roa16.sent += 1;
		const answer = roa16.answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
			return nodeParameterValue(parameters, name, rest);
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

	try {
		roa16.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa16.failure = failure;
	}
}

// Reading the output

function outputItems(state: State): Item[] {
	const roa16 = roa16Of(state);
	expect(roa16.ran, 'the node has not run').toBe(true);
	expect(roa16.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa16.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of roa16.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		items.push(...(output as Item[]));
	}
	items.forEach((item, index) => {
		expect(isObject(item?.json), `the json of output item ${index + 1} is an object`).toBe(true);
	});
	return items;
}

function itemWithId(state: State, id: string): Record<string, unknown> {
	const found = outputItems(state).filter((item) => item.json.id === id);
	expect(found.length, `output items with id ${id}`).toBe(1);
	return (found[0] as Item).json;
}

function expectHolds(json: Record<string, unknown>, name: string, value: unknown, where: string): void {
	expect(has(json, name), `${where} holds a field named ${name}`).toBe(true);
	expect(json[name], `${name} of ${where}`).toStrictEqual(value);
}

// The value a field must hold: a number for awarenessLevel and awarenessTypeId, else the text.
function expectedValue(name: string, text: string): string | number {
	return numberFields.has(name) ? Number(text) : text;
}

// Given

Given('the Weather Alert resource with operation Get Many and Output Simplified', (state: State) => {
	roa16Of(state).settings = [
		['Resource', 'Weather Alert'],
		['Operation', 'Get Many'],
		['Output', 'Simplified'],
	];
});

Given(/^Language "(en|no)"$/, (state: State, language: string) => {
	roa16Of(state).settings.push(['Language', language]);
});

Given(
	/^Language "(en|no)" and Geographic Domain "([a-z]+)"$/,
	(state: State, language: string, domain: string) => {
		roa16Of(state).settings.push(['Language', language], ['Geographic Domain', domain]);
	},
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/metalerts\/[a-z0-9-]+\.json) \(status (\d+)\)$/,
	(state: State, file: string, status: string) => {
		const answer = recordedAnswer(file);
		expect(answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		roa16Of(state).answer = answer;
	},
);

Given(
	/^MET answers with status (\d+), content type (\S+) and the body of (test\/fixtures\/metalerts\/[a-z0-9-]+\.json)$/,
	(state: State, status: string, contentType: string, file: string) => {
		roa16Of(state).answer = plainAnswer(Number(status), contentType, file);
	},
);

// When

When('the node runs for one input item', async (state: State) => {
	await runNode(roa16Of(state));
});

// Then

Then(/^the first item, id "([^"]*)", holds:$/, (state: State, id: string, table: DataTable) => {
	const [first] = outputItems(state);
	expect(first, 'output item 1').toBeDefined();
	const json = (first as Item).json;
	expect(json.id, 'id of the first item').toBe(id);
	const rows = table.hashes();
	expect(rows.length, 'rows of the table').toBeGreaterThan(0);
	for (const row of rows) {
		const name = String(row.field).trim();
		const text = String(row.value).trim();
		const type = String(row.type).trim();
		expect(['number', 'string'], `type ${type} in the table`).toContain(type);
		expectHolds(json, name, type === 'number' ? Number(text) : text, 'the first item');
		expect(typeof json[name], `type of ${name}`).toBe(type);
	}
});

Then(/^the item with id "([^"]*)" holds (awarenessLevel .+)$/, (state: State, id: string, list: string) => {
	roa16Of(state).current = id;
	const json = itemWithId(state, id);
	const entry = /^(?:, | and )?([A-Za-z]+) (?:"([^"]*)"|(\d+))/;
	let remaining = list;
	let count = 0;
	while (remaining !== '') {
		const match = entry.exec(remaining);
		expect(match, `cannot read the values ${remaining}`).not.toBeNull();
		const [whole, name, quoted, digits] = match as RegExpExecArray;
		expectHolds(json, name as string, quoted !== undefined ? quoted : Number(digits), `the item with id ${id}`);
		count += 1;
		remaining = remaining.slice(whole.length);
	}
	expect(count, 'number of values read from the step').toBe(5);
});

Then('awarenessLevel and awarenessTypeId are numbers, not strings', (state: State) => {
	const id = roa16Of(state).current;
	expect(id, 'no item was named before').toBeDefined();
	const json = itemWithId(state, id as string);
	expect(typeof json.awarenessLevel, 'type of awarenessLevel').toBe('number');
	expect(typeof json.awarenessTypeId, 'type of awarenessTypeId').toBe('number');
});

Then('the items hold, by id:', (state: State, table: DataTable) => {
	const rows = table.hashes();
	expect(rows.length, 'rows of the table').toBeGreaterThan(0);
	for (const row of rows) {
		const id = String(row.id).trim();
		const json = itemWithId(state, id);
		for (const name of [...levelFields, ...typeFields]) {
			expect(has(row, name), `the table has a column ${name}`).toBe(true);
			expectHolds(json, name, expectedValue(name, String(row[name]).trim()), `the item with id ${id}`);
		}
	}
});

Then(
	/^each of the (\d+) items holds awarenessLevel, awarenessColour, awarenessLevelName, awarenessTypeId and awarenessTypeName$/,
	(state: State, count: string) => {
		const items = outputItems(state);
		expect(items.length, 'number of output items').toBe(Number(count));
		items.forEach((item, index) => {
			for (const name of [...levelFields, ...typeFields]) {
				expect(has(item.json, name), `item ${index + 1} holds a field named ${name}`).toBe(true);
				expect(item.json[name] ?? null, `${name} of item ${index + 1}`).not.toBeNull();
			}
		});
	},
);

function expectJoined(state: State, fields: string[], separator: string, property: string): void {
	const items = outputItems(state);
	const features = answeredProperties(roa16Of(state));
	expect(items.length, 'number of output items').toBe(features.length);
	for (const feature of features) {
		const id = String(feature.id);
		const json = itemWithId(state, id);
		const joined = fields
			.map((name) => {
				expect(has(json, name), `the item with id ${id} holds a field named ${name}`).toBe(true);
				return String(json[name]);
			})
			.join(separator);
		expect(joined, `${fields.join(', ')} of the item with id ${id}, joined`).toBe(feature[property]);
	}
}

Then(
	/^for each item, awarenessLevel, awarenessColour and awarenessLevelName joined with "([^"]*)" give back that feature's awareness_level$/,
	(state: State, separator: string) => {
		expectJoined(state, levelFields, separator, 'awareness_level');
	},
);

Then(
	/^for each item, awarenessTypeId and awarenessTypeName joined with "([^"]*)" give back that feature's awareness_type$/,
	(state: State, separator: string) => {
		expectJoined(state, typeFields, separator, 'awareness_type');
	},
);
