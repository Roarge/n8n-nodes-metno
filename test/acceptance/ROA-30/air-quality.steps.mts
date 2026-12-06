// Step definitions for test/acceptance/ROA-30/air-quality.feature (R-AQ-01 to R-AQ-05). See
// README.md in this directory for what the tests rely on.
//
// The node is found as test/acceptance/ROA-11/README.md describes and run with a fake execution
// context of the same kind. The fake HTTP helpers record every request and answer with the
// response the scenario gives. Nothing reaches the network.
//
// Every definition here has priority -1. In this directory's project the definitions of this
// directory are lifted above all others, so they win. Elsewhere they lose to any definition of the
// same text with the usual priority 0, so they never make another issue's step ambiguous.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type LoadedNode,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const name = '([A-Za-z][A-Za-z0-9_]*)';
const low = -1;

// The key under which the area class is kept among the settings. Its display name is open, so
// the parameter is found by its options (see README.md).
const areaClass = 'area class';
const areaClassValues = ['grunnkrets', 'fylke', 'kommune', 'delomrade'];
// A setting that means: the parameter must be shown, and is left at its default.
const leftEmpty = Symbol('left empty');

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

type Setting = string | number | typeof leftEmpty;

interface Roa30 {
	settings: Map<string, Setting>;
	answer?: Answer;
	// The parsed body the answer is made of, when it is JSON.
	served?: Record<string, unknown>;
	sent: Array<Record<string, unknown>>;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
	operationOption?: Record<string, unknown>;
}

interface State {
	roa30?: Roa30;
}

type Json = Record<string, unknown>;

function stateOf(state: State): Roa30 {
	state.roa30 ??= { settings: new Map(), sent: [], ran: false };
	return state.roa30;
}

function isObject(value: unknown): value is Json {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: Json, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

// A recording: its bytes with the status and headers of its .meta.json, gzip-compressed when the
// recorded content-encoding is gzip.
function recordedAnswer(file: string): Answer {
	const meta = metaOf(file);
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// A described answer: the status, the content type and the plain body, nothing else.
function describedAnswer(statusCode: number, contentType: string, text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode,
		headers: { 'content-type': contentType, 'content-length': String(body.length) },
		body,
	};
}

function parsedFile(file: string): Json {
	return JSON.parse(readFileSync(repoFile(file), 'utf8')) as Json;
}

// Reading the requests

function requestUrl(options: Json): string {
	let url = typeof options.url === 'string' ? options.url : '';
	const base = options.baseURL;
	if (typeof base === 'string' && base !== '' && !/^[a-z]+:\/\//i.test(url)) {
		url = `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
	}
	const qs = options.qs;
	if (qs !== null && typeof qs === 'object') {
		const extra = Object.entries(qs as Json)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
		if (extra.length > 0) {
			url += (url.includes('?') ? '&' : '?') + extra.join('&');
		}
	}
	return url;
}

function onlyRequest(roa30: Roa30): Json {
	expect(roa30.ran, 'the node has not run').toBe(true);
	expect(roa30.sent.length, 'number of requests sent').toBe(1);
	return roa30.sent[0] as Json;
}

function queryPairs(options: Json): string[] {
	const url = requestUrl(options);
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	return query === '' ? [] : query.split('&');
}

// "a, b and c" as a list.
function listOf(text: string): string[] {
	return text
		.split(/, | and /)
		.map((part) => part.trim())
		.filter((part) => part !== '');
}

// Parameters of the node

function propertiesOf(node: LoadedNode): NodeProperty[] {
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

function optionsOf(property: NodeProperty): Json[] {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Json[];
}

class ItemParameters {
	private readonly values: Json = {};

	constructor(private readonly properties: NodeProperty[]) {}

	set(key: string, value: unknown): void {
		this.values[key] = value;
	}

	value(key: string, depth = 0): unknown {
		if (has(this.values, key)) {
			return this.values[key];
		}
		const shown = this.properties.find((property) => property.name === key && this.isShown(property, depth));
		return shown === undefined ? undefined : structuredClone(shown.default);
	}

	isShown(property: NodeProperty, depth = 0): boolean {
		if (depth > 10) {
			return false;
		}
		for (const [key, allowed] of Object.entries(property.displayOptions?.show ?? {})) {
			if (key.startsWith('@') || !Array.isArray(allowed)) {
				continue;
			}
			if (!allowed.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		for (const [key, hidden] of Object.entries(property.displayOptions?.hide ?? {})) {
			if (key.startsWith('@') || !Array.isArray(hidden)) {
				continue;
			}
			if (hidden.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		return true;
	}

	shownWhere(what: string, test: (property: NodeProperty) => boolean): NodeProperty {
		const shown = this.properties.filter((property) => test(property) && this.isShown(property));
		expect(shown.length, `parameters shown for ${what}`).toBe(1);
		return shown[0] as NodeProperty;
	}

	shownByDisplayName(displayName: string): NodeProperty {
		return this.shownWhere(`display name ${displayName}`, (property) => property.displayName === displayName);
	}

	// The one shown options parameter that offers all four area classes as option values.
	shownAreaClass(): NodeProperty {
		return this.shownWhere('the area class', (property) => {
			if (property.type !== 'options' || !Array.isArray(property.options)) {
				return false;
			}
			const values = (property.options as Json[]).map((option) => option.value);
			return areaClassValues.every((value) => values.includes(value));
		});
	}

	setOptionByName(property: NodeProperty, given: string): void {
		const option = optionsOf(property).find((candidate) => candidate.name === given);
		expect(option, `parameter ${String(property.displayName)} offers no option named ${given}`).toBeDefined();
		this.set(String(property.name), (option as Json).value);
	}

	setOptionByValue(property: NodeProperty, given: string, many: boolean): void {
		const option = optionsOf(property).find((candidate) => candidate.value === given);
		expect(option, `parameter ${String(property.displayName)} offers no option with value ${given}`).toBeDefined();
		this.set(String(property.name), many ? [given] : given);
	}

	setText(property: NodeProperty, given: string | number): void {
		this.set(String(property.name), property.type === 'string' ? String(given) : Number(given));
	}

	all(): Json {
		return { ...this.values };
	}
}

function nodeParameterValue(parameters: ItemParameters, path: string, fallback: unknown, hasFallback: boolean): unknown {
	const [first, ...rest] = path.split('.');
	let current: unknown = parameters.value(first as string);
	for (const key of rest) {
		current = current !== null && typeof current === 'object' ? (current as Json)[key] : undefined;
	}
	if (current === undefined) {
		if (hasFallback) {
			return fallback;
		}
		throw new Error(`Could not get parameter ${path}`);
	}
	return current;
}

const settingOrder = [
	'Resource',
	'Operation',
	'Output',
	'Location Type',
	'Latitude',
	'Longitude',
	areaClass,
	'Station',
	'Variable',
];

function applySettings(parameters: ItemParameters, settings: Map<string, Setting>): void {
	for (const key of settingOrder) {
		const given = settings.get(key);
		if (given === undefined) {
			continue;
		}
		if (key === areaClass) {
			const property = parameters.shownAreaClass();
			if (given !== leftEmpty) {
				parameters.setOptionByValue(property, String(given), false);
			}
			continue;
		}
		const property = parameters.shownByDisplayName(key);
		if (given === leftEmpty) {
			continue;
		}
		if (['Resource', 'Operation', 'Output', 'Location Type'].includes(key)) {
			parameters.setOptionByName(property, String(given));
		} else if (key === 'Variable' && (property.type === 'options' || property.type === 'multiOptions')) {
			parameters.setOptionByValue(property, String(given), property.type === 'multiOptions');
		} else if (key === 'Station' || key === 'Variable') {
			parameters.set(String(property.name), String(given));
		} else {
			parameters.setText(property, given);
		}
	}
}

// Running the node

async function runNode(roa30: Roa30): Promise<void> {
	vi.useRealTimers();
	roa30.ran = true;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = propertiesOf(node);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');

	const parameters = new ItemParameters(properties);
	applySettings(parameters, roa30.settings);

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-30-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const inputItems = [{ json: {} }];
	const staticData: Record<string, Json> = {};

	const send = async (options: unknown): Promise<unknown> => {
		roa30.sent.push((options ?? {}) as Json);
		const answer = roa30.answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const context = {
		getInputData: () => inputItems,
		getNode: () => inode,
		getNodeParameter: (parameterName: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return nodeParameterValue(parameters, parameterName, rest[0], rest.length > 0);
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
		roa30.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa30.failure = failure;
	}
}

// Reading the output

function outputItems(roa30: Roa30): Json[] {
	expect(roa30.ran, 'the node has not run').toBe(true);
	expect(roa30.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa30.output), 'the node returned no list of outputs').toBe(true);
	const items: Json[] = [];
	for (const output of roa30.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		for (const item of output as Array<{ json?: unknown }>) {
			expect(isObject(item?.json), `the json of output item ${items.length + 1} is an object`).toBe(true);
			items.push(item.json as Json);
		}
	}
	return items;
}

function itemNumber(roa30: Roa30, n: number): Json {
	const items = outputItems(roa30);
	expect(items.length, 'number of output items').toBeGreaterThanOrEqual(n);
	return items[n - 1] as Json;
}

function unitsOf(json: Json, n: number): Json {
	expect(isObject(json.units), `units of item ${n} is a plain object`).toBe(true);
	return json.units as Json;
}

function servedEntries(roa30: Roa30): Json[] {
	const data = roa30.served?.data;
	const time = isObject(data) ? data.time : undefined;
	expect(Array.isArray(time), 'the served body has a data.time list').toBe(true);
	return time as Json[];
}

// Every variable name that occurs in an entry of the served body.
function servedVariableNames(roa30: Roa30): Set<string> {
	const names = new Set<string>();
	for (const entry of servedEntries(roa30)) {
		if (isObject(entry.variables)) {
			for (const key of Object.keys(entry.variables)) {
				names.add(key);
			}
		}
	}
	return names;
}

function variableFields(roa30: Roa30, json: Json): string[] {
	const names = servedVariableNames(roa30);
	return Object.keys(json)
		.filter((key) => names.has(key))
		.sort();
}

function expectValueAndUnit(json: Json, n: number, field: string, value: string, unitField: string, unit: string): void {
	expect(has(json, field), `item ${n} holds a field named ${field}`).toBe(true);
	expect(json[field], `the value of ${field} in item ${n}`).toStrictEqual(Number(value));
	const units = unitsOf(json, n);
	expect(has(units, unitField), `units of item ${n} holds an entry for ${unitField}`).toBe(true);
	expect(units[unitField], `units.${unitField} of item ${n}`).toBe(unit);
}

function failureOf(roa30: Roa30): { message?: unknown; description?: unknown; failure?: { cause?: unknown } } {
	expect(roa30.ran, 'the node has not run').toBe(true);
	expect(roa30.failure, 'execute threw an error').toBeDefined();
	return roa30.failure as { message?: unknown; description?: unknown; failure?: { cause?: unknown } };
}

function descriptionOf(roa30: Roa30): string {
	const description = failureOf(roa30).description;
	expect(typeof description, 'the error description is text').toBe('string');
	return description as string;
}

function setCoordinates(roa30: Roa30, latitude: string, longitude: string): void {
	roa30.settings.set('Latitude', Number(latitude));
	roa30.settings.set('Longitude', Number(longitude));
}

function setUp(roa30: Roa30, locationType: string): void {
	roa30.settings.set('Resource', 'Air Quality');
	roa30.settings.set('Operation', 'Get');
	roa30.settings.set('Location Type', locationType);
}

// Given: the parameters

Given(
	/^the Air Quality resource with operation Get and Location Type (Coordinates|Station)$/,
	(state: State, locationType: string) => {
		setUp(stateOf(state), locationType);
	},
	low,
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number} and area class (left at its default|set to [a-z]+)$`),
	(state: State, latitude: string, longitude: string, setting: string) => {
		const roa30 = stateOf(state);
		setCoordinates(roa30, latitude, longitude);
		roa30.settings.set(areaClass, setting.startsWith('set to ') ? setting.slice('set to '.length) : leftEmpty);
	},
	low,
);

Given(
	'Variable empty',
	(state: State) => {
		stateOf(state).settings.set('Variable', leftEmpty);
	},
	low,
);

Given(
	/^Station "([^"]*)"$/,
	(state: State, station: string) => {
		stateOf(state).settings.set('Station', station);
	},
	low,
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number}, the default area class and Variable "([^"]*)"$`),
	(state: State, latitude: string, longitude: string, variable: string) => {
		const roa30 = stateOf(state);
		setCoordinates(roa30, latitude, longitude);
		roa30.settings.set(areaClass, leftEmpty);
		roa30.settings.set('Variable', variable);
	},
	low,
);

Given(
	new RegExp(
		`^the Air Quality resource with operation Get, Location Type Coordinates, Latitude ${number}, Longitude ${number} and Output (Simplified)$`,
	),
	(state: State, latitude: string, longitude: string, output: string) => {
		const roa30 = stateOf(state);
		setUp(roa30, 'Coordinates');
		setCoordinates(roa30, latitude, longitude);
		roa30.settings.set('Output', output);
	},
	low,
);

Given(
	new RegExp(`^the Air Quality resource with operation Get, Location Type Coordinates, Latitude ${number} and Longitude ${number}$`),
	(state: State, latitude: string, longitude: string) => {
		const roa30 = stateOf(state);
		setUp(roa30, 'Coordinates');
		setCoordinates(roa30, latitude, longitude);
	},
	low,
);

Given(
	/^the Air Quality resource with operation Get, Location Type Station and Station "([^"]*)"$/,
	(state: State, station: string) => {
		const roa30 = stateOf(state);
		setUp(roa30, 'Station');
		roa30.settings.set('Station', station);
	},
	low,
);

Given(
	'the node description of MET Norway Weather',
	(state: State) => {
		stateOf(state);
	},
	low,
);

// Given: the answers

Given(
	/^MET answers with the recorded response (test\/fixtures\/\S+\.json) \(status (\d+)\)$/,
	(state: State, file: string, status: string) => {
		const roa30 = stateOf(state);
		roa30.answer = recordedAnswer(file);
		expect(roa30.answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		roa30.served = parsedFile(file);
	},
	low,
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/\S+\.json) \(status (\d+)\), whose "meta\.location" holds latitude "([^"]*)" and longitude "([^"]*)" as strings$/,
	(state: State, file: string, status: string, latitude: string, longitude: string) => {
		const roa30 = stateOf(state);
		roa30.answer = recordedAnswer(file);
		expect(roa30.answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		roa30.served = parsedFile(file);
		const location = (roa30.served.meta as Json | undefined)?.location as Json | undefined;
		expect(location?.latitude, `meta.location.latitude of ${file}`).toBe(latitude);
		expect(location?.longitude, `meta.location.longitude of ${file}`).toBe(longitude);
	},
	low,
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/\S+\.json) \(status (\d+), content type ([^,]+), body (\{.*\})\)$/,
	(state: State, file: string, status: string, contentType: string, body: string) => {
		const roa30 = stateOf(state);
		roa30.answer = recordedAnswer(file);
		expect(roa30.answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		expect(roa30.answer.headers['content-type'], `recorded content type of ${file}`).toBe(contentType);
		expect(parsedFile(file), `recorded body of ${file}`).toStrictEqual(JSON.parse(body));
		roa30.served = parsedFile(file);
	},
	low,
);

Given(
	/^MET answers with status (\d+), content type (\S+) and the body of (test\/fixtures\/\S+\.json) with the first entry's "reason" replaced by (\{.*\})$/,
	(state: State, status: string, contentType: string, file: string, reason: string) => {
		const roa30 = stateOf(state);
		const body = parsedFile(file);
		const entries = (body.data as Json).time as Json[];
		(entries[0] as Json).reason = JSON.parse(reason) as unknown;
		roa30.served = body;
		roa30.answer = describedAnswer(Number(status), contentType, JSON.stringify(body));
	},
	low,
);

Given(
	/^MET answers with status (\d+), content type (\S+) and body (\{.*\})$/,
	(state: State, status: string, contentType: string, body: string) => {
		const roa30 = stateOf(state);
		roa30.served = JSON.parse(body) as Json;
		roa30.answer = describedAnswer(Number(status), contentType, body);
	},
	low,
);

// When

When(
	'the node runs for one input item',
	async (state: State) => {
		await runNode(stateOf(state));
	},
	low,
);

When(
	"the Air Quality resource's Get operation option is read",
	async (state: State) => {
		const roa30 = stateOf(state);
		const properties = propertiesOf(await loadWeatherNode());
		const resources = properties.filter((property) => property.displayName === 'Resource');
		expect(resources.length, 'parameters named Resource').toBe(1);
		const resource = optionsOf(resources[0] as NodeProperty).filter((option) => option.name === 'Air Quality');
		expect(resource.length, 'Resource options named Air Quality').toBe(1);
		const value = (resource[0] as Json).value;
		const operations = properties.filter((property) => {
			const shownFor = property.displayOptions?.show?.resource;
			return property.displayName === 'Operation' && Array.isArray(shownFor) && shownFor.includes(value);
		});
		expect(operations.length, 'Operation parameters shown for Air Quality').toBe(1);
		const get = optionsOf(operations[0] as NodeProperty).filter((option) => option.name === 'Get');
		expect(get.length, 'Air Quality Operation options named Get').toBe(1);
		roa30.operationOption = get[0] as Json;
	},
	low,
);

// Then: requests

Then(
	/^it sends one GET request to "([^"]+)"$/,
	(state: State, address: string) => {
		const options = onlyRequest(stateOf(state));
		expect(String(options.method ?? 'GET').toUpperCase(), 'request method').toBe('GET');
		expect(requestUrl(options).split('?')[0], 'request address').toBe(address);
	},
	low,
);

Then(
	/^the query holds exactly (.+)$/,
	(state: State, list: string) => {
		const pairs = queryPairs(onlyRequest(stateOf(state)));
		expect([...pairs].sort(), 'query parameters').toStrictEqual(listOf(list).sort());
	},
	low,
);

Then(
	/^the query holds neither ([a-z_]+) nor ([a-z_]+)$/,
	(state: State, first: string, second: string) => {
		const keys = queryPairs(onlyRequest(stateOf(state))).map((pair) => pair.split('=')[0]);
		expect(keys, 'query parameter names').not.toContain(first);
		expect(keys, 'query parameter names').not.toContain(second);
	},
	low,
);

// Then: the operation description

function operationDescription(roa30: Roa30): string {
	expect(roa30.operationOption, 'the operation option has been read').toBeDefined();
	const description = (roa30.operationOption as Json).description;
	expect(typeof description, 'the description of the Get option is text').toBe('string');
	return description as string;
}

Then(
	'its description says that MET states the availability and content of this product may change without notice',
	(state: State) => {
		// The wording is checked by review. The test checks the words the statement cannot do without.
		const description = operationDescription(stateOf(state));
		expect(description, 'the operation description').toContain('MET');
		expect(description, 'the operation description').toContain('change');
	},
	low,
);

Then(
	/^the description contains the words "([^"]+)"$/,
	(state: State, words: string) => {
		expect(operationDescription(stateOf(state)), 'the operation description').toContain(words);
	},
	low,
);

// Then: simplified items

Then(
	/^it outputs (\d+) items, one per entry of "data\.time", in MET's order$/,
	(state: State, count: string) => {
		const roa30 = stateOf(state);
		const items = outputItems(roa30);
		const entries = servedEntries(roa30);
		expect(entries.length, 'entries of data.time in the served body').toBe(Number(count));
		expect(items.length, 'number of output items').toBe(Number(count));
		items.forEach((json, index) => {
			const entry = entries[index] as Json;
			expect([json.from, json.to], `from and to of item ${index + 1}`).toStrictEqual([entry.from, entry.to]);
		});
	},
	low,
);

Then(
	/^the first item holds from "([^"]*)", to "([^"]*)" and reftime "([^"]*)"$/,
	(state: State, from: string, to: string, reftime: string) => {
		const json = itemNumber(stateOf(state), 1);
		expect(json.from, 'from of item 1').toBe(from);
		expect(json.to, 'to of item 1').toBe(to);
		expect(json.reftime, 'reftime of item 1').toBe(reftime);
	},
	low,
);

Then(
	/^the first item holds (\d+) variable fields, one per key of "variables" in that entry$/,
	(state: State, count: string) => {
		const roa30 = stateOf(state);
		const json = itemNumber(roa30, 1);
		const variables = (servedEntries(roa30)[0] as Json).variables as Record<string, { value: unknown }>;
		const keys = Object.keys(variables).sort();
		expect(keys.length, 'variables in the first entry').toBe(Number(count));
		expect(variableFields(roa30, json), 'variable fields of item 1').toStrictEqual(keys);
		for (const key of keys) {
			expect(json[key], `the value of ${key} in item 1`).toStrictEqual(variables[key]?.value);
		}
	},
	low,
);

Then(
	new RegExp(`^the first item holds ${name} ${number} with units\\.${name} "([^"]*)"$`),
	(state: State, field: string, value: string, unitField: string, unit: string) => {
		expectValueAndUnit(itemNumber(stateOf(state), 1), 1, field, value, unitField, unit);
	},
	low,
);

Then(
	/^the first item holds reasonVariables (\[.*\]) and reasonSources (\[.*\])$/,
	(state: State, variables: string, sources: string) => {
		const json = itemNumber(stateOf(state), 1);
		expect(has(json, 'reasonVariables'), 'item 1 holds reasonVariables').toBe(true);
		expect(json.reasonVariables, 'reasonVariables of item 1').toStrictEqual(JSON.parse(variables));
		expect(has(json, 'reasonSources'), 'item 1 holds reasonSources').toBe(true);
		expect(json.reasonSources, 'reasonSources of item 1').toStrictEqual(JSON.parse(sources));
	},
	low,
);

Then(
	/^item (\d+) holds from "([^"]*)" and to "([^"]*)"$/,
	(state: State, n: string, from: string, to: string) => {
		const json = itemNumber(stateOf(state), Number(n));
		expect(json.from, `from of item ${n}`).toBe(from);
		expect(json.to, `to of item ${n}`).toBe(to);
	},
	low,
);

Then(
	/^item (\d+) holds (\d+) variable fields: (.+)$/,
	(state: State, n: string, count: string, list: string) => {
		const roa30 = stateOf(state);
		const names = listOf(list).sort();
		expect(names.length, 'variable names in the scenario').toBe(Number(count));
		expect(variableFields(roa30, itemNumber(roa30, Number(n))), `variable fields of item ${n}`).toStrictEqual(names);
	},
	low,
);

Then(
	new RegExp(
		`^item (\\d+) holds ${name} ${number} with units\\.${name} "([^"]*)" and ${name} ${number} with units\\.${name} "([^"]*)"$`,
	),
	(
		state: State,
		n: string,
		field1: string,
		value1: string,
		unitField1: string,
		unit1: string,
		field2: string,
		value2: string,
		unitField2: string,
		unit2: string,
	) => {
		const json = itemNumber(stateOf(state), Number(n));
		expectValueAndUnit(json, Number(n), field1, value1, unitField1, unit1);
		expectValueAndUnit(json, Number(n), field2, value2, unitField2, unit2);
	},
	low,
);

Then(
	/^item (\d+) has no field "([^"]+)" and no field "([^"]+)"$/,
	(state: State, n: string, first: string, second: string) => {
		const json = itemNumber(stateOf(state), Number(n));
		expect(has(json, first), `item ${n} holds a field named ${first}`).toBe(false);
		expect(has(json, second), `item ${n} holds a field named ${second}`).toBe(false);
	},
	low,
);

Then(
	/^every item holds locationName "([^"]*)", areaclass "([^"]*)", areacode "([^"]*)" and path "([^"]*)"$/,
	(state: State, locationName: string, areaclass: string, areacode: string, path: string) => {
		const items = outputItems(stateOf(state));
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		items.forEach((json, index) => {
			expect(
				{ locationName: json.locationName, areaclass: json.areaclass, areacode: json.areacode, path: json.path },
				`location fields of item ${index + 1}`,
			).toStrictEqual({ locationName, areaclass, areacode, path });
		});
	},
	low,
);

Then(
	new RegExp(`^every item holds latitude ${number} and longitude ${number}, both numbers$`),
	(state: State, latitude: string, longitude: string) => {
		const items = outputItems(stateOf(state));
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		items.forEach((json, index) => {
			expect(json.latitude, `latitude of item ${index + 1}`).toStrictEqual(Number(latitude));
			expect(json.longitude, `longitude of item ${index + 1}`).toStrictEqual(Number(longitude));
		});
	},
	low,
);

// Then: errors

Then(
	'the item fails with an API error',
	(state: State) => {
		const failure = failureOf(stateOf(state));
		expect(failure, 'the error is a NodeApiError').toBeInstanceOf(NodeApiError);
	},
	low,
);

Then(
	/^the failure cause is "([^"]+)"$/,
	(state: State, cause: string) => {
		expect(failureOf(stateOf(state)).failure?.cause, 'failure cause').toBe(cause);
	},
	low,
);

Then(
	/^the message is "([^"]*)"$/,
	(state: State, message: string) => {
		expect(failureOf(stateOf(state)).message, 'error message').toBe(message);
	},
	low,
);

Then(
	/^the message is not "([^"]*)"$/,
	(state: State, message: string) => {
		expect(failureOf(stateOf(state)).message, 'error message').not.toBe(message);
	},
	low,
);

Then(
	'the description names Norway as the area covered',
	(state: State) => {
		// "MET Norway" names the institute and not the area, so it does not count.
		const description = descriptionOf(stateOf(state)).split('MET Norway').join('');
		expect(description, 'the error description without "MET Norway"').toContain('Norway');
	},
	low,
);

Then(
	/^the description contains "([^"]*)"$/,
	(state: State, text: string) => {
		expect(descriptionOf(stateOf(state)), 'the error description').toContain(text);
	},
	low,
);
