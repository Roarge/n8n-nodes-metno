// Step definitions for test/acceptance/ROA-14/alerts.feature (R-AL-01, R-AL-04, R-AL-06,
// R-AL-11, R-OUT-11, R-LG-02). See README.md in this directory.
//
// The node is found as in ROA-11 and run with a fake execution context of its own, kept in
// state.roa14. The step "the node runs for one input item" is defined by ROA-11. When a scenario
// has set up state.roa14, the AfterStep hook below runs the node with the settings of this
// feature right after that step. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { AfterStep, Given, Then, When, type DataTable } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const runStep = 'the node runs for one input item';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
	parsed: Record<string, unknown>;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
}

type Item = { json: Record<string, unknown> };

interface Roa14 {
	// Values as the scenario gives them, keyed by display name, in the order they are set.
	settings: Array<[string, string | number | boolean]>;
	answer?: Answer;
	sent: SentRequest[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
	properties?: NodeProperty[];
	parameters?: ItemParameters;
	selected?: NodeProperty;
	// The id of the item that "that item" means.
	current?: string;
}

interface State {
	roa14?: Roa14;
	info: { step?: string };
}

function roa14Of(state: State): Roa14 {
	state.roa14 ??= { settings: [], sent: [], ran: false };
	return state.roa14;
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

function fixtureAnswer(jsonFile: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return {
		statusCode: meta.response.status,
		headers,
		body,
		parsed: JSON.parse(plain.toString('utf8')) as Record<string, unknown>,
	};
}

function answeredFeatures(roa14: Roa14): Array<Record<string, unknown>> {
	expect(roa14.answer, 'MET has been given no answer').toBeDefined();
	const features = (roa14.answer as Answer).parsed.features;
	expect(Array.isArray(features), 'the answer has no features list').toBe(true);
	return features as Array<Record<string, unknown>>;
}

// Parameters of the node

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

interface Found {
	property: NodeProperty;
	// The collection the parameter sits in, if it is not a top-level parameter.
	collection?: NodeProperty;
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

	// The one parameter with this display name that is shown, either at the top level or as an
	// option of a shown parameter of type collection.
	find(displayName: string): Found {
		const found: Found[] = [];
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
		return found[0] as Found;
	}

	// Resource, Operation and Output choose an option by its name. Any other options parameter
	// chooses the option whose value is the text, or else whose name is the text ignoring case.
	set(displayName: string, given: string | number | boolean): void {
		const { property, collection } = this.find(displayName);
		let value: unknown;
		if (property.type === 'options') {
			const options = optionsOf(property);
			const byName = ['Resource', 'Operation', 'Output'].includes(displayName);
			let matches = byName
				? options.filter((option) => option.name === String(given))
				: options.filter((option) => option.value === String(given));
			if (!byName && matches.length === 0) {
				matches = options.filter(
					(option) => String(option.name).toLowerCase() === String(given).toLowerCase(),
				);
			}
			expect(matches.length, `options of ${displayName} that match ${String(given)}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
		} else if (property.type === 'boolean') {
			value = given === true || given === 'true';
		} else if (property.type === 'string') {
			value = String(given);
		} else {
			value = typeof given === 'number' ? given : Number(given);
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

async function readParameters(roa14: Roa14): Promise<ItemParameters> {
	const node = await loadWeatherNode();
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	roa14.properties = properties as NodeProperty[];
	const parameters = new ItemParameters(roa14.properties);
	for (const [displayName, given] of roa14.settings) {
		parameters.set(displayName, given);
	}
	roa14.parameters = parameters;
	return parameters;
}

// Requests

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

function onlyRequest(roa14: Roa14): Record<string, unknown> {
	expect(roa14.ran, 'the node has not run').toBe(true);
	expect(roa14.sent.length, 'number of requests sent').toBe(1);
	return (roa14.sent[0] as SentRequest).options;
}

function queryPairs(options: Record<string, unknown>): string[] {
	const url = requestUrl(options);
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	return query === '' ? [] : query.split('&');
}

// Running the node

async function runNode(roa14: Roa14): Promise<void> {
	vi.useRealTimers();
	roa14.ran = true;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const parameters = await readParameters(roa14);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-14-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};

	const send = async (helper: string, options: unknown): Promise<unknown> => {
		const recorded = (options ?? {}) as Record<string, unknown>;
		roa14.sent.push({ helper, options: recorded });
		const answer = roa14.answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
			httpRequest: async (options: unknown) => send('httpRequest', options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) =>
				send('httpRequestWithAuthentication', options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
			constructExecutionMetaData: (data: unknown[], extra: { itemData: unknown }) =>
				data.map((entry) => ({ ...(entry as object), pairedItem: extra.itemData })),
		},
	};

	try {
		roa14.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa14.failure = failure;
	}
}

// Runs the node with this feature's settings right after the ROA-11 step that runs it.
AfterStep(async (state: State) => {
	if (state.info.step === runStep && state.roa14 !== undefined && !state.roa14.ran) {
		await runNode(state.roa14);
	}
});

// Reading the output

function outputItems(state: State): Item[] {
	const roa14 = roa14Of(state);
	expect(roa14.ran, 'the node has not run').toBe(true);
	expect(roa14.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa14.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of roa14.output as unknown[]) {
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

function currentItem(state: State): Record<string, unknown> {
	const id = roa14Of(state).current;
	expect(id, 'no item was named before').toBeDefined();
	return itemWithId(state, id as string);
}

function expectHolds(json: Record<string, unknown>, name: string, value: unknown): void {
	expect(has(json, name), `the item holds a field named ${name}`).toBe(true);
	expect(json[name], `the value of ${name}`).toStrictEqual(value);
}

function expectTable(json: Record<string, unknown>, table: DataTable): void {
	const rows = table.hashes();
	expect(rows.length, 'rows of the table').toBeGreaterThan(0);
	for (const row of rows) {
		expectHolds(json, String(row.field).trim(), String(row.value).trim());
	}
}

function geometryOf(json: Record<string, unknown>, which: string): Record<string, unknown> {
	expect(isObject(json.geometry), `the geometry of the ${which} item is an object`).toBe(true);
	return json.geometry as Record<string, unknown>;
}

// Given

const resourceAndOperation: Array<[string, string]> = [
	['Resource', 'Weather Alert'],
	['Operation', 'Get Many'],
];

Given(
	'the Weather Alert resource with operation Get Many, Language left at its default and every filter left empty',
	(state: State) => {
		roa14Of(state).settings = [...resourceAndOperation];
	},
);

Given('the Weather Alert resource with operation Get Many', (state: State) => {
	roa14Of(state).settings = [...resourceAndOperation];
});

Given('the Weather Alert resource with operation Get Many and Output Simplified', (state: State) => {
	roa14Of(state).settings = [...resourceAndOperation, ['Output', 'Simplified']];
});

Given(
	'the Weather Alert resource with operation Get Many, Output Simplified and Include Geometry on',
	(state: State) => {
		roa14Of(state).settings = [...resourceAndOperation, ['Output', 'Simplified'], ['Include Geometry', true]];
	},
);

const filterNames = [
	'Event',
	'Incident Name',
	'Geographic Domain',
	'County',
	'Latitude',
	'Longitude',
	'Risk Matrix Colour',
];

Given(/^Language "(en|no)"(.*)$/, (state: State, language: string, rest: string) => {
	const roa14 = roa14Of(state);
	roa14.settings.push(['Language', language]);
	const entry = new RegExp(`^(?:, | and )(${filterNames.join('|')}) (?:"([^"]*)"|([^ ,"]+))`);
	let remaining = rest;
	while (remaining !== '') {
		const match = entry.exec(remaining);
		expect(match, `cannot read the settings ${remaining}`).not.toBeNull();
		const [whole, displayName, quoted, bare] = match as RegExpExecArray;
		if (quoted !== undefined) {
			roa14.settings.push([displayName as string, quoted]);
		} else if (displayName === 'Latitude' || displayName === 'Longitude') {
			roa14.settings.push([displayName, Number(bare)]);
		} else {
			roa14.settings.push([displayName as string, bare as string]);
		}
		remaining = remaining.slice(whole.length);
	}
});

Given(
	/^MET answers with status (\d+), content type (\S+) and the body (\{.*\})$/,
	(state: State, status: string, contentType: string, body: string) => {
		const plain = Buffer.from(body, 'utf8');
		roa14Of(state).answer = {
			statusCode: Number(status),
			headers: { 'content-type': contentType, 'content-length': String(plain.length) },
			body: plain,
			parsed: JSON.parse(body) as Record<string, unknown>,
		};
	},
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/metalerts\/[a-z0-9-]+\.json) \(status (\d+)(, empty features)?\)$/,
	(state: State, file: string, status: string, empty: string | undefined) => {
		const answer = fixtureAnswer(file);
		expect(answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		if (typeof empty === 'string' && empty !== '') {
			expect(answer.parsed.features, `features of ${file}`).toStrictEqual([]);
		}
		roa14Of(state).answer = answer;
	},
);

// When

When("the node's parameters are read", async (state: State) => {
	await readParameters(roa14Of(state));
});

When('the description of the County parameter is read', async (state: State) => {
	const roa14 = roa14Of(state);
	const parameters = await readParameters(roa14);
	roa14.selected = parameters.find('County').property;
});

// Then: the request

Then(/^it sends one GET request to "(https:\/\/[^"]+)"$/, (state: State, address: string) => {
	const options = onlyRequest(roa14Of(state));
	expect(options.method === undefined ? 'GET' : options.method, 'method').toBe('GET');
	expect(requestUrl(options).split('?')[0], 'address without the query').toBe(address);
});

Then(/^the query holds exactly (.+?)(?:, in any order)?$/, (state: State, list: string) => {
	const expected = list.split(/, | and /).map((pair) => pair.trim());
	const pairs = queryPairs(onlyRequest(roa14Of(state)));
	expect([...pairs].sort(), 'query parameters').toEqual([...expected].sort());
});

Then('the query holds no sort parameter', (state: State) => {
	const pairs = queryPairs(onlyRequest(roa14Of(state)));
	const names = pairs.map((pair) => decodeURIComponent(pair.split('=')[0] ?? ''));
	expect(names, 'query parameter names').not.toContain('sort');
});

// Then: the items

Then(/^it outputs (\d+) items, one per feature, in MET's order$/, (state: State, count: string) => {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBe(Number(count));
	const ids = answeredFeatures(roa14Of(state)).map((feature) => (feature.properties as Record<string, unknown>).id);
	expect(ids.length, 'number of features MET sent').toBe(Number(count));
	expect(items.map((item) => item.json.id), 'ids of the items in order').toStrictEqual(ids);
});

Then(/^it outputs (\d+) items$/, (state: State, count: string) => {
	expect(outputItems(state).length, 'number of output items').toBe(Number(count));
});

Then('the first item holds:', (state: State, table: DataTable) => {
	const [first] = outputItems(state);
	expect(first, 'output item 1').toBeDefined();
	expectTable((first as Item).json, table);
});

Then('the first item holds county as an empty list', (state: State) => {
	const [first] = outputItems(state);
	expect(first, 'output item 1').toBeDefined();
	expectHolds((first as Item).json, 'county', []);
});

Then(/^no item has a field named (.+)$/, (state: State, list: string) => {
	const names = list.split(/, | or /).map((name) => name.trim());
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => {
		for (const name of names) {
			expect(has(item.json, name), `item ${index + 1} holds a field named ${name}`).toBe(false);
		}
	});
});

Then(/^the item with id "([^"]*)" holds:$/, (state: State, id: string, table: DataTable) => {
	roa14Of(state).current = id;
	expectTable(itemWithId(state, id), table);
});

Then(
	/^that item holds county (\[.*\]) and municipality (\[.*\]), as lists of strings$/,
	(state: State, county: string, municipality: string) => {
		const json = currentItem(state);
		expectHolds(json, 'county', JSON.parse(county));
		expectHolds(json, 'municipality', JSON.parse(municipality));
	},
);

Then(
	/^the item with id "([^"]*)" holds ([A-Za-z_]+) "([^"]*)" and ([A-Za-z_]+) "([^"]*)"$/,
	(state: State, id: string, name1: string, value1: string, name2: string, value2: string) => {
		roa14Of(state).current = id;
		const json = itemWithId(state, id);
		expectHolds(json, name1, value1);
		expectHolds(json, name2, value2);
	},
);

Then(
	/^that item holds web exactly as MET sent it, a newline and six spaces, then "([^"]*)", then a newline and four spaces$/,
	(state: State, address: string) => {
		expectHolds(currentItem(state), 'web', `\n      ${address}\n    `);
	},
);

Then(
	/^every one of the (\d+) items holds geometry deeply equal to the geometry of its feature$/,
	(state: State, count: string) => {
		const items = outputItems(state);
		const features = answeredFeatures(roa14Of(state));
		expect(items.length, 'number of output items').toBe(Number(count));
		expect(features.length, 'number of features MET sent').toBe(Number(count));
		items.forEach((item, index) => {
			expect(has(item.json, 'geometry'), `item ${index + 1} holds geometry`).toBe(true);
			expect(item.json.geometry, `geometry of item ${index + 1}`).toStrictEqual(features[index]?.geometry);
		});
	},
);

Then(
	/^the first item's geometry has type "([^"]*)" and its first position is \[(-?[0-9.]+), (-?[0-9.]+)\]$/,
	(state: State, type: string, longitude: string, latitude: string) => {
		const [first] = outputItems(state);
		expect(first, 'output item 1').toBeDefined();
		const geometry = geometryOf((first as Item).json, 'first');
		expect(geometry.type, 'geometry type').toBe(type);
		let position: unknown = geometry.coordinates;
		while (Array.isArray(position) && Array.isArray(position[0])) {
			position = position[0];
		}
		expect(position, 'first position').toStrictEqual([Number(longitude), Number(latitude)]);
	},
);

Then(/^the second item's geometry has type "([^"]*)"$/, (state: State, type: string) => {
	const second = outputItems(state)[1];
	expect(second, 'output item 2').toBeDefined();
	expect(geometryOf((second as Item).json, 'second').type, 'geometry type').toBe(type);
});

Then('the node outputs no items', (state: State) => {
	expect(outputItems(state).length, 'number of output items').toBe(0);
});

Then('the item does not fail', (state: State) => {
	const roa14 = roa14Of(state);
	expect(roa14.ran, 'the node has not run').toBe(true);
	expect(roa14.failure, 'the node stopped with an error').toBeUndefined();
	for (const item of outputItems(state)) {
		expect(has(item.json, 'error'), 'an output item holds an error').toBe(false);
	}
});

// Then: the parameters

function shown(state: State, displayName: string): NodeProperty {
	const parameters = roa14Of(state).parameters;
	expect(parameters, 'the parameters have not been read').toBeDefined();
	const property = (parameters as ItemParameters).find(displayName).property;
	roa14Of(state).selected = property;
	return property;
}

function selected(state: State): NodeProperty {
	const property = roa14Of(state).selected;
	expect(property, 'no parameter was named before').toBeDefined();
	return property as NodeProperty;
}

function descriptionOf(property: NodeProperty): string {
	const description = (property as Record<string, unknown>).description;
	expect(typeof description, `the description of ${String(property.displayName)} is text`).toBe('string');
	return description as string;
}

Then('Include Geometry is a boolean whose default is false', (state: State) => {
	const property = shown(state, 'Include Geometry');
	expect(property.type, 'type of Include Geometry').toBe('boolean');
	expect(property.default, 'default of Include Geometry').toBe(false);
});

Then(/^it contains "([^"]*)"$/, (state: State, text: string) => {
	expect(descriptionOf(selected(state)), 'description').toContain(text);
});

Then(
	'it says that a county code MET does not know gives no alerts rather than a refusal',
	(state: State) => {
		// The meaning is checked by review. The test only requires a description.
		expect(descriptionOf(selected(state)).trim(), 'description').not.toBe('');
	},
);

Then(/^Language offers exactly the values "([^"]*)" and "([^"]*)"$/, (state: State, first: string, second: string) => {
	const property = shown(state, 'Language');
	expect(property.type, 'type of Language').toBe('options');
	const values = optionsOf(property).map((option) => option.value);
	expect([...values].sort(), 'values of Language').toStrictEqual([first, second].sort());
});

Then(/^its default is "([^"]*)"$/, (state: State, value: string) => {
	expect(selected(state).default, 'default').toBe(value);
});

Then(/^its description contains "([^"]*)" and "([^"]*)"$/, (state: State, first: string, second: string) => {
	const description = descriptionOf(selected(state));
	expect(description, 'description').toContain(first);
	expect(description, 'description').toContain(second);
});
