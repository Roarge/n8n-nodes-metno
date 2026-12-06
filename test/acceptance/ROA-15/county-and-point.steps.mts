// Step definitions for test/acceptance/ROA-15/county-and-point.feature (R-AL-02, R-AL-03).
// See README.md in this directory.
//
// Every step of the feature is defined here, so a definition of the same text elsewhere does not
// apply. The node is found as in ROA-11 and run once, in the When step, with a fake execution
// context kept in state.roa15. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	repoFile,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
	// The query of the recorded request, for a recorded answer.
	recordedQuery?: string;
}

type Item = { json: Record<string, unknown> };

interface Roa15 {
	// Values as the scenario gives them, by display name, in the order they are set.
	settings: Array<[string, string]>;
	answer?: Answer;
	sent: Array<Record<string, unknown>>;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface State {
	roa15?: Roa15;
}

function roa15Of(state: State): Roa15 {
	state.roa15 ??= { settings: [], sent: [], ran: false };
	return state.roa15;
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function fixtureAnswer(jsonFile: string): Answer & { parsed: Record<string, unknown> } {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	const index = meta.request.path.indexOf('?');
	return {
		statusCode: meta.response.status,
		headers,
		body,
		recordedQuery: index < 0 ? '' : meta.request.path.slice(index + 1),
		parsed: JSON.parse(plain.toString('utf8')) as Record<string, unknown>,
	};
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

	// The one shown parameter with this display name, at the top level or as an option of a
	// shown parameter of type collection.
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

	// Resource and Operation choose the option with that name. Any other options parameter
	// chooses the option whose value is the text, or else whose name is the text ignoring case.
	// A string parameter gets the text, and any other type a JavaScript number.
	set(displayName: string, given: string): void {
		const { property, collection } = this.find(displayName);
		let value: unknown;
		if (property.type === 'options') {
			expect(Array.isArray(property.options), `parameter ${displayName} has no options`).toBe(true);
			const options = property.options as Array<Record<string, unknown>>;
			const byName = displayName === 'Resource' || displayName === 'Operation';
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

function onlyRequest(roa15: Roa15): Record<string, unknown> {
	expect(roa15.ran, 'the node has not run').toBe(true);
	expect(roa15.sent.length, 'number of requests sent').toBe(1);
	return roa15.sent[0] as Record<string, unknown>;
}

function queryPairs(options: Record<string, unknown>): string[] {
	const url = requestUrl(options);
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	return query === '' ? [] : query.split('&');
}

function expectQuery(roa15: Roa15, expected: string[]): void {
	const pairs = queryPairs(onlyRequest(roa15));
	expect([...pairs].sort(), 'query parameters').toEqual([...expected].sort());
}

// Running the node

async function runNode(roa15: Roa15): Promise<void> {
	vi.useRealTimers();
	roa15.ran = true;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	const parameters = new ItemParameters(properties as NodeProperty[]);
	for (const [displayName, given] of roa15.settings) {
		parameters.set(displayName, given);
	}

	const version = node.instance.description.version;
	const typeVersion = Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1);
	const inode: INode = {
		id: 'roa-15-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion,
		position: [0, 0] as [number, number],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};

	const send = async (options: unknown): Promise<unknown> => {
		roa15.sent.push((options ?? {}) as Record<string, unknown>);
		const answer = roa15.answer ?? { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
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
		roa15.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		roa15.failure = failure;
	}
}

// Given

Given('the Weather Alert resource with operation Get Many', (state: State) => {
	roa15Of(state).settings = [
		['Resource', 'Weather Alert'],
		['Operation', 'Get Many'],
	];
});

Given(/^Language "(en|no)" and County "([^"]*)"$/, (state: State, language: string, county: string) => {
	roa15Of(state).settings.push(['Language', language], ['County', county]);
});

// County is not set, so it holds its default.
Given(/^Language "(en|no)" and County left empty$/, (state: State, language: string) => {
	roa15Of(state).settings.push(['Language', language]);
});

Given(
	/^Language "(en|no)", Latitude (-?[0-9.]+) and Longitude (-?[0-9.]+)$/,
	(state: State, language: string, latitude: string, longitude: string) => {
		roa15Of(state).settings.push(['Language', language], ['Latitude', latitude], ['Longitude', longitude]);
	},
);

Given(/^County "([^"]*)"$/, (state: State, county: string) => {
	roa15Of(state).settings.push(['County', county]);
});

// A coordinate given as empty is not set, so it holds its default.
Given(
	/^Latitude (empty|-?[0-9.]+) and Longitude (empty|-?[0-9.]+)$/,
	(state: State, latitude: string, longitude: string) => {
		const roa15 = roa15Of(state);
		if (latitude !== 'empty') {
			roa15.settings.push(['Latitude', latitude]);
		}
		if (longitude !== 'empty') {
			roa15.settings.push(['Longitude', longitude]);
		}
	},
);

Given(
	/^MET answers with status (\d+), content type (\S+) and the body (\{.*\})$/,
	(state: State, status: string, contentType: string, body: string) => {
		const plain = Buffer.from(body, 'utf8');
		JSON.parse(body);
		roa15Of(state).answer = {
			statusCode: Number(status),
			headers: { 'content-type': contentType, 'content-length': String(plain.length) },
			body: plain,
		};
	},
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/metalerts\/[a-z0-9-]+\.json) \(status (\d+), empty features\)$/,
	(state: State, file: string, status: string) => {
		const answer = fixtureAnswer(file);
		expect(answer.statusCode, `recorded status of ${file}`).toBe(Number(status));
		expect(answer.parsed.features, `features of ${file}`).toStrictEqual([]);
		roa15Of(state).answer = answer;
	},
);

// When

When('the node runs for one input item', async (state: State) => {
	await runNode(roa15Of(state));
});

// Then: the request

Then(/^it sends one GET request to "(https:\/\/[^"]+)"$/, (state: State, address: string) => {
	const options = onlyRequest(roa15Of(state));
	expect(options.method === undefined ? 'GET' : options.method, 'method').toBe('GET');
	expect(requestUrl(options).split('?')[0], 'address without the query').toBe(address);
});

Then(/^the query holds exactly (.+), as in the recorded request$/, (state: State, list: string) => {
	const roa15 = roa15Of(state);
	const expected = list.split(/, | and /).map((pair) => pair.trim());
	const recorded = roa15.answer?.recordedQuery;
	expect(recorded, 'the answer is not a recorded one').toBeDefined();
	expect([...(recorded as string).split('&')].sort(), 'query of the recorded request').toEqual([...expected].sort());
	expectQuery(roa15, expected);
});

Then(/^the query holds exactly (?!.*, as in the recorded request$)(.+?)(?:, in any order)?$/, (state: State, list: string) => {
	expectQuery(
		roa15Of(state),
		list.split(/, | and /).map((pair) => pair.trim()),
	);
});

Then('no request is sent', (state: State) => {
	const roa15 = roa15Of(state);
	expect(roa15.ran, 'the node has not run').toBe(true);
	expect(roa15.sent.length, 'number of requests sent').toBe(0);
});

// Then: the outcome

Then('the item fails with an input error', (state: State) => {
	const roa15 = roa15Of(state);
	expect(roa15.ran, 'the node has not run').toBe(true);
	expect(roa15.failure, 'the node did not fail').toBeDefined();
	expect(roa15.failure, 'the error is not an input error').toBeInstanceOf(NodeOperationError);
	expect(roa15.failure, 'the error is an API error').not.toBeInstanceOf(NodeApiError);
});

Then('the item does not fail', (state: State) => {
	const roa15 = roa15Of(state);
	expect(roa15.ran, 'the node has not run').toBe(true);
	expect(roa15.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa15.output), 'the node returned no list of outputs').toBe(true);
	for (const output of roa15.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		for (const item of output as Item[]) {
			expect(isObject(item?.json), 'the json of an output item is an object').toBe(true);
			expect(has(item.json, 'error'), 'an output item holds an error').toBe(false);
		}
	}
});
