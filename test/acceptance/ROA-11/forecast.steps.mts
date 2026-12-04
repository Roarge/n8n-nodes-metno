// Step definitions for test/acceptance/ROA-11/forecast.feature (R-FC-01, R-REQ-03, R-OUT-02,
// R-UI-01). See README.md in this directory for what the tests rely on.
//
// The node is found from the n8n section of package.json and its execute method is run with a
// fake execution context. Parameters are found by their display names among the parameters shown
// for the chosen Resource and Operation. The fake HTTP helpers record every request and answer
// with the recorded responses under test/fixtures/. Nothing reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type LoadedNode,
	type NodeProperty,
} from './package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '(-?[0-9]+(?:\\.[0-9]+)?)';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
}

// Values as the scenario gives them, keyed by display name. Option values are option names.
type Settings = Record<string, string | number>;

interface Roa11 {
	common: Settings;
	items: Settings[];
	answers: Map<number, Answer>;
	defaultAnswer?: Answer;
	sent: SentRequest[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
	properties?: NodeProperty[];
	selected?: NodeProperty;
}

interface Roa11State {
	roa11?: Roa11;
	// Read by the shared step "exactly one request is sent" (test/acceptance/ROA-7 and ROA-8).
	roa8?: { sent?: unknown[] };
}

function stateOf(state: Roa11State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		state.roa8 = { sent: roa11.sent };
	}
	return state.roa11;
}

// Recorded responses

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function fixtureAnswer(jsonFile: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// Without an answer given by the scenario, a request is answered with the Locationforecast
// recording made for the same path and query, or with 404 and an empty body.
function recordedAnswerFor(url: string): Answer {
	const dir = 'test/fixtures/locationforecast';
	for (const file of readdirSync(repoFile(dir))) {
		if (!file.endsWith('.meta.json')) {
			continue;
		}
		const meta = JSON.parse(readFileSync(repoFile(`${dir}/${file}`), 'utf8')) as FixtureMeta;
		const body = `${dir}/${file.replace(/\.meta\.json$/, '.json')}`;
		if (`https://api.met.no/weatherapi${meta.request.path}` === url && existsSync(repoFile(body))) {
			return fixtureAnswer(body);
		}
	}
	return { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
}

function parsedFixture(name: string): unknown {
	return JSON.parse(readFileSync(repoFile(`test/fixtures/locationforecast/${name}`), 'utf8')) as unknown;
}

// Reading the requests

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

function onlyRequest(roa11: Roa11): Record<string, unknown> {
	expect(roa11.sent.length, 'number of requests sent').toBe(1);
	return (roa11.sent[0] as SentRequest).options;
}

function queryPairs(options: Record<string, unknown>): string[] {
	const url = requestUrl(options);
	const index = url.indexOf('?');
	const query = index < 0 ? '' : url.slice(index + 1).split('#')[0] ?? '';
	return query === '' ? [] : query.split('&');
}

// Parameters of the node

function propertiesOf(node: LoadedNode): NodeProperty[] {
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of one item, keyed by parameter name, as n8n holds them in the node.
class ItemParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	set(name: string, value: unknown): void {
		this.values[name] = value;
	}

	has(name: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.values, name);
	}

	// The value n8n gives for a parameter: the value set, or the default of the parameter shown.
	value(name: string, depth = 0): unknown {
		if (this.has(name)) {
			return this.values[name];
		}
		const shown = this.properties.find((property) => property.name === name && this.isShown(property, depth));
		return shown === undefined ? undefined : structuredClone(shown.default);
	}

	isShown(property: NodeProperty, depth = 0): boolean {
		if (depth > 10) {
			return false;
		}
		const show = property.displayOptions?.show ?? {};
		for (const [key, allowed] of Object.entries(show)) {
			if (key.startsWith('@') || !Array.isArray(allowed)) {
				continue;
			}
			if (!allowed.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		const hide = property.displayOptions?.hide ?? {};
		for (const [key, hidden] of Object.entries(hide)) {
			if (key.startsWith('@') || !Array.isArray(hidden)) {
				continue;
			}
			if (hidden.includes(this.value(key, depth + 1))) {
				return false;
			}
		}
		return true;
	}

	shownByDisplayName(displayName: string): NodeProperty {
		const shown = this.properties.filter(
			(property) => property.displayName === displayName && this.isShown(property),
		);
		expect(shown.length, `parameters named ${displayName} shown for this Resource and Operation`).toBe(1);
		return shown[0] as NodeProperty;
	}

	// Sets a parameter given by display name. An option is chosen by its name, a number field
	// gets a number and a text field gets the text.
	setByDisplayName(displayName: string, given: string | number): void {
		const property = this.shownByDisplayName(displayName);
		const name = String(property.name);
		if (Array.isArray(property.options) && property.type === 'options') {
			const option = optionsOf(property).find((candidate) => candidate.name === String(given));
			expect(option, `parameter ${displayName} offers no option ${String(given)}`).toBeDefined();
			this.set(name, (option as Record<string, unknown>).value);
		} else if (property.type === 'string') {
			this.set(name, String(given));
		} else {
			this.set(name, typeof given === 'number' ? given : Number(given));
		}
	}

	all(): Record<string, unknown> {
		return { ...this.values };
	}
}

function nodeParameterValue(
	parameters: ItemParameters,
	path: string,
	fallback: unknown,
	hasFallback: boolean,
): unknown {
	const [first, ...rest] = path.split('.');
	let current: unknown = parameters.value(first as string);
	for (const key of rest) {
		current =
			current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined;
	}
	if (current === undefined) {
		if (hasFallback) {
			return fallback;
		}
		throw new Error(`Could not get parameter ${path}`);
	}
	return current;
}

// Running the node

const settingOrder = ['Resource', 'Operation', 'Detail', 'Output', 'Latitude', 'Longitude', 'Altitude'];

async function runNode(roa11: Roa11): Promise<void> {
	vi.useRealTimers();
	roa11.ran = true;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	const properties = propertiesOf(node);
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');

	const perItem = roa11.items.map((itemSettings) => {
		const parameters = new ItemParameters(properties);
		const settings: Settings = { ...roa11.common, ...itemSettings };
		for (const displayName of settingOrder) {
			const given = settings[displayName];
			if (given !== undefined) {
				parameters.setByDisplayName(displayName, given);
			}
		}
		return parameters;
	});

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-11-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: (perItem[0] as ItemParameters).all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const inputItems = roa11.items.map(() => ({ json: {} }));
	const staticData: Record<string, Record<string, unknown>> = {};

	const send = async (helper: string, options: unknown): Promise<unknown> => {
		const index = roa11.sent.length;
		const recorded = (options ?? {}) as Record<string, unknown>;
		roa11.sent.push({ helper, options: recorded });
		const answer =
			roa11.answers.get(index) ?? roa11.defaultAnswer ?? recordedAnswerFor(requestUrl(recorded));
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
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			const parameters = perItem[itemIndex];
			if (parameters === undefined) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return nodeParameterValue(parameters, name, rest[0], rest.length > 0);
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
		roa11.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa11.failure = failure;
	}
}

function outputItems(roa11: Roa11): Array<{ json: Record<string, unknown> }> {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa11.output), 'the node returned no list of outputs').toBe(true);
	const items: Array<{ json: Record<string, unknown> }> = [];
	for (const output of roa11.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		items.push(...(output as Array<{ json: Record<string, unknown> }>));
	}
	return items;
}

function dataOf(item: { json: Record<string, unknown> } | undefined): Record<string, unknown> {
	expect(item, 'no such output item').toBeDefined();
	return (item as { json: Record<string, unknown> }).json.data as Record<string, unknown>;
}

function timeSteps(data: Record<string, unknown>): Array<Record<string, unknown>> {
	const properties = data?.properties as Record<string, unknown> | undefined;
	const steps = properties?.timeseries;
	expect(Array.isArray(steps), 'data.properties.timeseries is not a list').toBe(true);
	return steps as Array<Record<string, unknown>>;
}

// Given

Given('a MET Norway Weather API credential whose Contact is usable', (state: Roa11State) => {
	stateOf(state);
});

Given(
	/^the MET Norway Weather node with Resource "([^"]*)" and Operation "([^"]*)"$/,
	(state: Roa11State, resource: string, operation: string) => {
		const roa11 = stateOf(state);
		roa11.common.Resource = resource;
		roa11.common.Operation = operation;
	},
);

Given('Detail left at its default', (state: Roa11State) => {
	delete stateOf(state).common.Detail;
});

Given(/^(Detail|Output) set to (Compact|Complete|Raw)$/, (state: Roa11State, field: string, choice: string) => {
	stateOf(state).common[field] = choice;
});

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number} and Altitude ${number}$`),
	(state: Roa11State, latitude: string, longitude: string, altitude: string) => {
		stateOf(state).items = [
			{ Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) },
		];
	},
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number} and Altitude left empty$`),
	(state: Roa11State, latitude: string, longitude: string) => {
		stateOf(state).items = [{ Latitude: Number(latitude), Longitude: Number(longitude) }];
	},
);

Given(
	new RegExp(
		`^Forecast Get with Detail (Compact|Complete), Latitude ${number}, Longitude ${number}, Altitude ${number} and Output (Raw)$`,
	),
	(state: Roa11State, detail: string, latitude: string, longitude: string, altitude: string, output: string) => {
		const roa11 = stateOf(state);
		roa11.common = { Resource: 'Forecast', Operation: 'Get', Detail: detail, Output: output };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) }];
	},
);

Given(
	/^Forecast Get with Detail (Compact|Complete) and Output (Raw)$/,
	(state: Roa11State, detail: string, output: string) => {
		stateOf(state).common = { Resource: 'Forecast', Operation: 'Get', Detail: detail, Output: output };
	},
);

Given(
	new RegExp(
		`^two input items, the first with Latitude ${number}, Longitude ${number} and Altitude ${number}, the second with Latitude ${number} and Longitude ${number}$`,
	),
	(
		state: Roa11State,
		latitude1: string,
		longitude1: string,
		altitude1: string,
		latitude2: string,
		longitude2: string,
	) => {
		stateOf(state).items = [
			{ Latitude: Number(latitude1), Longitude: Number(longitude1), Altitude: Number(altitude1) },
			{ Latitude: Number(latitude2), Longitude: Number(longitude2) },
		];
	},
);

Given(/^MET answers with (test\/fixtures\/[^ ]+\.json)$/, (state: Roa11State, file: string) => {
	stateOf(state).defaultAnswer = fixtureAnswer(file);
});

Given(
	/^MET answers the (first|second) request with (test\/fixtures\/[^ ]+\.json)$/,
	(state: Roa11State, which: string, file: string) => {
		stateOf(state).answers.set(which === 'first' ? 0 : 1, fixtureAnswer(file));
	},
);

Given('the description of the MET Norway Weather node', (state: Roa11State) => {
	stateOf(state);
});

// When

When('the node runs for one input item', async (state: Roa11State) => {
	const roa11 = stateOf(state);
	expect(roa11.items.length, 'the scenario gives one input item').toBe(1);
	await runNode(roa11);
});

When('the node runs', async (state: Roa11State) => {
	await runNode(stateOf(state));
});

When('its parameters are read', async (state: Roa11State) => {
	const roa11 = stateOf(state);
	roa11.properties = propertiesOf(await loadWeatherNode());
});

// Then: requests

Then('exactly two requests are sent', (state: Roa11State) => {
	expect(stateOf(state).sent.length, 'number of requests sent').toBe(2);
});

Then(/^it is a ([A-Z]+) to (https:\/\/\S+)$/, (state: Roa11State, method: string, address: string) => {
	const options = onlyRequest(stateOf(state));
	expect(options.method === undefined ? 'GET' : options.method, 'method').toBe(method);
	const url = requestUrl(options);
	expect(url.split('?')[0], 'address without the query').toBe(address);
});

Then(/^its query parameters are exactly (.+), in any order$/, (state: Roa11State, list: string) => {
	const expected = list.split(/, | and /).map((pair) => pair.trim());
	const pairs = queryPairs(onlyRequest(stateOf(state)));
	expect([...pairs].sort(), 'query parameters').toEqual([...expected].sort());
});

Then('no altitude parameter is sent, not even an empty one', (state: Roa11State) => {
	const pairs = queryPairs(onlyRequest(stateOf(state)));
	const names = pairs.map((pair) => decodeURIComponent(pair.split('=')[0] ?? ''));
	expect(names, 'query parameter names').not.toContain('altitude');
});

// Then: output

Then(/^the node outputs exactly (one|two) items?(, in input order)?$/, (state: Roa11State, count: string) => {
	expect(outputItems(stateOf(state)).length, 'number of output items').toBe(count === 'one' ? 1 : 2);
});

Then('the item has exactly two top-level fields, data and source', (state: Roa11State) => {
	const [item] = outputItems(stateOf(state));
	expect(item, 'no output item').toBeDefined();
	expect(Object.keys((item as { json: object }).json).sort()).toEqual(['data', 'source']);
});

Then(/^data deep-equals the parsed JSON of ([a-z0-9-]+\.json)$/, (state: Roa11State, name: string) => {
	const [item] = outputItems(stateOf(state));
	expect(dataOf(item)).toStrictEqual(parsedFixture(name));
});

Then(
	/^data\.properties\.timeseries holds (\d+) time steps, the first with time "([^"]*)"$/,
	(state: Roa11State, count: string, time: string) => {
		const [item] = outputItems(stateOf(state));
		const steps = timeSteps(dataOf(item));
		expect(steps.length, 'number of time steps').toBe(Number(count));
		expect(steps[0]?.time, 'time of the first step').toBe(time);
	},
);

Then('source is an object', (state: Roa11State) => {
	const [item] = outputItems(stateOf(state));
	expect(item, 'no output item').toBeDefined();
	const source = (item as { json: Record<string, unknown> }).json.source;
	expect(source !== null && typeof source === 'object' && !Array.isArray(source), 'source is an object').toBe(
		true,
	);
});

Then(
	/^the data of the (first|second) item deep-equals the parsed JSON of ([a-z0-9-]+\.json), with (\d+) time steps$/,
	(state: Roa11State, which: string, name: string, count: string) => {
		const items = outputItems(stateOf(state));
		const data = dataOf(items[which === 'first' ? 0 : 1]);
		expect(data).toStrictEqual(parsedFixture(name));
		expect(timeSteps(data).length, 'number of time steps').toBe(Number(count));
	},
);

// Then: the description

Then(
	/^it has a parameter with display name "([^"]*)", name "([^"]*)" and noDataExpression true(?:, shown when Resource is "([^"]*)")?$/,
	(state: Roa11State, displayName: string, name: string, resource: string | undefined) => {
		const roa11 = stateOf(state);
		expect(roa11.properties, 'the parameters have not been read').toBeDefined();
		let candidates = (roa11.properties as NodeProperty[]).filter((property) => property.displayName === displayName);
		if (typeof resource === 'string' && resource !== '') {
			candidates = candidates.filter((property) => {
				const shown = property.displayOptions?.show?.resource;
				return Array.isArray(shown) && shown.includes(resource);
			});
		}
		expect(candidates.length, `parameters with display name ${displayName}`).toBe(1);
		const property = candidates[0] as NodeProperty;
		expect(property.name, 'name').toBe(name);
		expect(property.noDataExpression, 'noDataExpression').toBe(true);
		roa11.selected = property;
	},
);

Then(
	/^that parameter offers the option "([^"]*)" with value "([^"]*)"(?: and action "([^"]*)")?$/,
	(state: Roa11State, name: string, value: string, action: string | undefined) => {
		const roa11 = stateOf(state);
		expect(roa11.selected, 'no parameter was found before').toBeDefined();
		const options = optionsOf(roa11.selected as NodeProperty).filter((option) => option.name === name);
		expect(options.length, `options named ${name}`).toBe(1);
		const option = options[0] as Record<string, unknown>;
		expect(option.value, 'value').toBe(value);
		if (typeof action === 'string' && action !== '') {
			expect(option.action, 'action').toBe(action);
		}
	},
);
