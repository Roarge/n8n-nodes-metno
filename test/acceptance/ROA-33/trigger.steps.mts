// Step definitions for test/acceptance/ROA-33/trigger.feature (R-TR-01, R-TR-02, R-TR-03,
// R-TR-04). See README.md in this directory.
//
// The trigger is found as trigger-loader.mts describes and polled through its poll method with a
// fake poll context kept in state.roa33. Its static data lives for the whole scenario and goes
// through JSON between polls, as n8n saves it. The clock is vitest's fake Date. Nothing here
// reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, repoFile, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName, type LoadedTrigger } from './trigger-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
	// The body as plain text, before any compression.
	text: string;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
}

type Item = { json: Record<string, unknown> };

interface PollResult {
	sent: SentRequest[];
	output?: unknown;
	failure?: unknown;
}

interface Roa33 {
	// Values as the scenario gives them, keyed by display name, in the order they are set.
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown>;
	answer?: Answer;
	// True when the scenario says MET answers, so the poll must send a request.
	answerMustBeUsed: boolean;
	// The poll of the When step.
	last?: PollResult;
	trigger?: LoadedTrigger;
	fakeClock: boolean;
}

interface State {
	roa33?: Roa33;
}

function roa33Of(state: State): Roa33 {
	state.roa33 ??= { settings: [], staticData: {}, answerMustBeUsed: false, fakeClock: false };
	return state.roa33;
}

function has(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The clock

function setClock(roa33: Roa33, instant: string): void {
	expect(Number.isNaN(Date.parse(instant)), `${instant} is a time`).toBe(false);
	if (!roa33.fakeClock) {
		vi.useFakeTimers({ toFake: ['Date'] });
		roa33.fakeClock = true;
	}
	vi.setSystemTime(new Date(instant));
}

After(async (state: State) => {
	if (state.roa33?.fakeClock === true) {
		vi.useRealTimers();
		state.roa33.fakeClock = false;
	}
});

// Answers

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

function fixtureText(jsonFile: string): string {
	return readFileSync(repoFile(jsonFile), 'utf8');
}

function fixtureFeatures(jsonFile: string): Array<Record<string, unknown>> {
	const parsed = JSON.parse(fixtureText(jsonFile)) as Record<string, unknown>;
	expect(Array.isArray(parsed.features), `${jsonFile} has a features list`).toBe(true);
	return parsed.features as Array<Record<string, unknown>>;
}

function fixtureIds(jsonFile: string): string[] {
	return fixtureFeatures(jsonFile).map((feature) => String((feature.properties as Record<string, unknown>).id));
}

// The recorded answer: status and lower-case headers from the .meta.json, the body gzip-compressed
// when those headers say content-encoding gzip.
function recordedAnswer(jsonFile: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(jsonFile.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(jsonFile));
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(meta.response.headers)) {
		headers[name.toLowerCase()] = value;
	}
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body, text: plain.toString('utf8') };
}

// A described answer: plain UTF-8 JSON.
function describedAnswer(statusCode: number, text: string, extra: Record<string, string> = {}): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode,
		headers: { 'content-type': 'application/json', 'content-length': String(body.length), ...extra },
		body,
		text,
	};
}

function emptyAnswer(statusCode: number): Answer {
	return { statusCode, headers: { 'content-length': '0' }, body: Buffer.alloc(0), text: '' };
}

// Parameters of the trigger

interface Found {
	property: NodeProperty;
	// The collection the parameter sits in, if it is not a top-level parameter.
	collection?: NodeProperty;
}

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

// The parameter values of the trigger, keyed by parameter name, as n8n holds them in the node.
class TriggerParameters {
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

	// An options parameter chooses the option whose value is the text, or else whose name is the
	// text ignoring case. A boolean gets true or false, a string the text, anything else a number.
	set(displayName: string, given: string | boolean): void {
		const { property, collection } = this.find(displayName);
		let value: unknown;
		if (property.type === 'options') {
			const options = optionsOf(property);
			let matches = options.filter((option) => option.value === String(given));
			if (matches.length === 0) {
				matches = options.filter(
					(option) => String(option.name).toLowerCase() === String(given).toLowerCase(),
				);
			}
			expect(matches.length, `options of ${displayName} that match ${String(given)}`).toBe(1);
			value = (matches[0] as Record<string, unknown>).value;
		} else if (property.type === 'boolean') {
			expect(typeof given, `${displayName} is set on or off`).toBe('boolean');
			value = given;
		} else if (property.type === 'string') {
			value = String(given);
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

function nodeParameterValue(parameters: TriggerParameters, path: string, rest: unknown[]): unknown {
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

async function triggerOf(roa33: Roa33): Promise<LoadedTrigger> {
	roa33.trigger ??= await loadAlertTrigger();
	return roa33.trigger;
}

async function propertiesOf(roa33: Roa33): Promise<NodeProperty[]> {
	const properties = (await triggerOf(roa33)).instance.description.properties;
	expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
	return properties as NodeProperty[];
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

// Polling

async function poll(roa33: Roa33): Promise<PollResult> {
	const trigger = await triggerOf(roa33);
	const credential = await loadWeatherCredential();
	const parameters = new TriggerParameters(await propertiesOf(roa33));
	for (const [displayName, given] of roa33.settings) {
		parameters.set(displayName, given);
	}
	expect(typeof trigger.instance.poll, 'the trigger has a poll method').toBe('function');

	const version = trigger.instance.description.version;
	const inode: INode = {
		id: 'roa33-trigger',
		name: triggerDisplayName,
		type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
		typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
		position: [0, 0],
		parameters: parameters.all() as INode['parameters'],
	};

	const result: PollResult = { sent: [] };
	const answer = roa33.answer;
	const send = async (helper: string, options: unknown) => {
		result.sent.push({ helper, options: isObject(options) ? options : {} });
		if (answer === undefined) {
			throw new Error('The scenario gives MET no answer for this request');
		}
		return {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
	};

	const staticData = roa33.staticData;
	const context = {
		getNode: () => inode,
		getNodeParameter: (name: string, ...rest: unknown[]) => nodeParameterValue(parameters, name, rest),
		getCredentials: async (type: string) => {
			if (type !== credential.name) {
				throw new NodeOperationError(inode, `Node does not have any credentials set for ${type}`);
			}
			return { [credential.contactField]: contact };
		},
		getWorkflowStaticData: (type: string) => {
			staticData[type] ??= {};
			return staticData[type];
		},
		getMode: () => 'trigger',
		getActivationMode: () => 'activate',
		getTimezone: () => 'UTC',
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send('httpRequest', options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) =>
				send('httpRequestWithAuthentication', options),
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((entry) =>
					entry !== null && typeof entry === 'object' && 'json' in entry ? entry : { json: entry },
				),
		},
	};

	try {
		result.output = await (trigger.instance.poll as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		result.failure = failure;
	}
	// n8n saves static data as JSON, so only what survives JSON reaches the next poll.
	roa33.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
	return result;
}

// A poll the scenario gives as having happened: it sent one request and did not fail.
async function earlierPoll(roa33: Roa33, instant: string, jsonFile: string): Promise<void> {
	setClock(roa33, instant);
	roa33.answer = recordedAnswer(jsonFile);
	const result = await poll(roa33);
	expect(result.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
	expect(result.failure, `the poll at ${instant} stopped with an error`).toBeUndefined();
	roa33.answer = undefined;
}

// Reading what a poll emits. Emitting nothing means poll resolves to null.

function lastPoll(roa33: Roa33): PollResult {
	expect(roa33.last, 'the trigger has not been polled').toBeDefined();
	return roa33.last as PollResult;
}

function expectNothing(result: PollResult): void {
	expect(result.failure, 'the poll stopped with an error').toBeUndefined();
	expect(result.output, 'what poll resolved to').toBeNull();
}

function emitted(result: PollResult): Item[] {
	expect(result.failure, 'the poll stopped with an error').toBeUndefined();
	expect(Array.isArray(result.output), 'poll resolved to a list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of result.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the poll is a list of items').toBe(true);
		items.push(...(output as Item[]));
	}
	items.forEach((item, index) => {
		expect(isObject(item?.json), `the json of emitted item ${index + 1} is an object`).toBe(true);
	});
	return items;
}

function expectCount(result: PollResult, count: number): Item[] {
	if (count === 0) {
		expectNothing(result);
		return [];
	}
	const items = emitted(result);
	expect(items.length, 'items emitted').toBe(count);
	return items;
}

function sortedIds(items: Item[]): string[] {
	return items.map((item) => String(item.json.id)).sort();
}

function newIds(later: string, earlier: string): string[] {
	const before = new Set(fixtureIds(earlier));
	return fixtureIds(later)
		.filter((id) => !before.has(id))
		.sort();
}

function itemWithId(items: Item[], id: string): Record<string, unknown> {
	const found = items.filter((item) => item.json.id === id);
	expect(found.length, `emitted items with id ${id}`).toBe(1);
	return (found[0] as Item).json;
}

// "awarenessLevel 3, awarenessColour "orange", county ["18", "55"] and lang "no"" as field and
// JSON value pairs.
function fieldValues(text: string): Array<[string, unknown]> {
	const pairs: Array<[string, unknown]> = [];
	const pattern = /(\w+) ("[^"]*"|\[[^\]]*\]|-?\d+(?:\.\d+)?)(?:, | and |$)/y;
	let match: RegExpExecArray | null;
	while (pattern.lastIndex < text.length && (match = pattern.exec(text)) !== null) {
		pairs.push([match[1] as string, JSON.parse(match[2] as string) as unknown]);
	}
	expect(pattern.lastIndex, `the whole of ${text} is read as fields and values`).toBe(text.length);
	expect(pairs.length).toBeGreaterThan(0);
	return pairs;
}

function listOf(text: string): string[] {
	return text.split(/, | or | and /).map((part) => part.trim());
}

// Criterion 1

Given("the package's node list", async (state: State) => {
	roa33Of(state);
});

When('the MET Norway Weather Alert Trigger node is read', async (state: State) => {
	await triggerOf(roa33Of(state));
});

Then('it is a polling trigger', async (state: State) => {
	const trigger = await triggerOf(roa33Of(state));
	const description = trigger.instance.description;
	expect(description.polling, 'description.polling').toBe(true);
	expect(typeof trigger.instance.poll, 'the trigger has a poll method').toBe('function');
	expect(Array.isArray(description.group), 'description.group is a list').toBe(true);
	expect(description.group as unknown[], 'description.group').toContain('trigger');
});

Then('it uses the MET Norway Weather API credential', async (state: State) => {
	const trigger = await triggerOf(roa33Of(state));
	const credential = await loadWeatherCredential();
	const credentials = trigger.instance.description.credentials;
	expect(Array.isArray(credentials), 'description.credentials is a list').toBe(true);
	const names = (credentials as unknown[]).map((entry) => (isObject(entry) ? entry.name : undefined));
	expect(names, 'credential types the trigger uses').toContain(credential.name);
});

Then(/^it offers (.+)$/, async (state: State, list: string) => {
	const parameters = new TriggerParameters(await propertiesOf(roa33Of(state)));
	for (const displayName of listOf(list)) {
		parameters.find(displayName);
	}
});

Then(
	'Language defaults to "en", and Include Geometry and Include Alerts Active at Start default to false',
	async (state: State) => {
		const parameters = new TriggerParameters(await propertiesOf(roa33Of(state)));
		const language = parameters.find('Language').property;
		expect(language.default, 'the default of Language').toBe('en');
		for (const displayName of ['Include Geometry', 'Include Alerts Active at Start']) {
			const property = parameters.find(displayName).property;
			expect(property.type, `the type of ${displayName}`).toBe('boolean');
			expect(property.default, `the default of ${displayName}`).toBe(false);
		}
	},
);

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, list: string) => {
	const roa33 = roa33Of(state);
	roa33.settings = [];
	for (const part of list.split(/, | and /)) {
		const text = /^(.+?) "([^"]*)"$/.exec(part);
		const flag = /^(.+) (on|off)$/.exec(part);
		if (text !== null) {
			roa33.settings.push([text[1] as string, text[2] as string]);
		} else {
			expect(flag, `${part} is a parameter with a value, or on or off`).not.toBeNull();
			roa33.settings.push([(flag as RegExpExecArray)[1] as string, (flag as RegExpExecArray)[2] === 'on']);
		}
	}
});

Given('its static data is empty', (state: State) => {
	roa33Of(state).staticData = {};
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	setClock(roa33Of(state), instant);
});

Given(
	/^its (?:first|second) poll at (\S+) was answered with (\S+)$/,
	async (state: State, instant: string, jsonFile: string) => {
		await earlierPoll(roa33Of(state), instant, jsonFile);
	},
);

Given(
	/^its next poll at (\S+) sent a request that MET answered with status (\d+) and an empty body$/,
	async (state: State, instant: string, status: string) => {
		const roa33 = roa33Of(state);
		setClock(roa33, instant);
		roa33.answer = emptyAnswer(Number(status));
		const result = await poll(roa33);
		expect(result.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		roa33.answer = undefined;
	},
);

Given('it was not polled after that', () => {
	// Nothing happens between the polls named before and the poll of the When step.
});

// What MET answers

Given(
	/^MET answers with the recorded response (\S+) \(status (\d+)(, \d+ features)?\)$/,
	(state: State, jsonFile: string, status: string, features: string | null | undefined) => {
		const roa33 = roa33Of(state);
		roa33.answer = recordedAnswer(jsonFile);
		expect(roa33.answer.statusCode, `the recorded status of ${jsonFile}`).toBe(Number(status));
		// The optional count of features, when the step gives one.
		const count = typeof features === 'string' ? /\d+/.exec(features) : null;
		if (count !== null) {
			expect(fixtureFeatures(jsonFile).length, `features in ${jsonFile}`).toBe(Number(count[0]));
		}
		roa33.answerMustBeUsed = true;
	},
);

Given(
	/^MET answers with status (\d+), content type application\/json and the body (\{.*\})$/,
	(state: State, status: string, body: string) => {
		const roa33 = roa33Of(state);
		roa33.answer = describedAnswer(Number(status), body);
		roa33.answerMustBeUsed = true;
	},
);

Given(
	/^MET answers with status (\d+), content type application\/json and the body of (\S+)$/,
	(state: State, status: string, jsonFile: string) => {
		const roa33 = roa33Of(state);
		roa33.answer = describedAnswer(Number(status), fixtureText(jsonFile));
		roa33.answerMustBeUsed = true;
	},
);

Given(
	/^MET answers with status (\d+), content type application\/json, Last-Modified "([^"]*)" and the body of (\S+) with lastChange replaced by "([^"]*)"$/,
	(state: State, status: string, lastModified: string, jsonFile: string, lastChange: string) => {
		const roa33 = roa33Of(state);
		const body = JSON.parse(fixtureText(jsonFile)) as Record<string, unknown>;
		expect(has(body, 'lastChange'), `${jsonFile} has lastChange`).toBe(true);
		body.lastChange = lastChange;
		roa33.answer = describedAnswer(Number(status), JSON.stringify(body), { 'last-modified': lastModified });
		roa33.answerMustBeUsed = true;
	},
);

Given(
	/^MET would answer with status (\d+) and the body of (\S+)$/,
	(state: State, status: string, jsonFile: string) => {
		const roa33 = roa33Of(state);
		roa33.answer = describedAnswer(Number(status), fixtureText(jsonFile));
		roa33.answerMustBeUsed = false;
	},
);

// The poll

When('n8n polls the trigger', async (state: State) => {
	const roa33 = roa33Of(state);
	roa33.last = await poll(roa33);
	if (roa33.answerMustBeUsed) {
		expect(roa33.last.sent.length, 'requests sent by the poll that MET answers').toBe(1);
	}
});

// Requests sent

Then(/^it sends one GET request to "([^"]*)"$/, (state: State, address: string) => {
	const result = lastPoll(roa33Of(state));
	expect(result.sent.length, 'requests sent by the poll').toBe(1);
	const options = (result.sent[0] as SentRequest).options;
	expect(options.method === undefined || options.method === 'GET', 'the request method is GET').toBe(true);
	expect(requestUrl(options).split('?')[0], 'the address of the request').toBe(address);
});

Then(
	/^the query holds exactly (.+), in any order$/,
	(state: State, list: string) => {
		const result = lastPoll(roa33Of(state));
		expect(result.sent.length, 'requests sent by the poll').toBe(1);
		const url = requestUrl((result.sent[0] as SentRequest).options);
		const index = url.indexOf('?');
		const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
		const pairs = query === '' ? [] : query.split('&');
		expect([...pairs].sort(), 'the query of the request').toStrictEqual(listOf(list).sort());
	},
);

Then(/^(no|one) request is sent$/, (state: State, how: string) => {
	const result = lastPoll(roa33Of(state));
	expect(result.sent.length, 'requests sent by the poll').toBe(how === 'one' ? 1 : 0);
});

// What is emitted

Then(/^(?:the trigger|it) emits nothing$/, (state: State) => {
	expectNothing(lastPoll(roa33Of(state)));
});

Then(/^it emits (\d+) items$/, (state: State, count: string) => {
	expectCount(lastPoll(roa33Of(state)), Number(count));
});

Then(/^it emits (\d+) items, one per feature$/, (state: State, count: string) => {
	const roa33 = roa33Of(state);
	const items = expectCount(lastPoll(roa33), Number(count));
	expect(roa33.answer, 'MET has been given an answer').toBeDefined();
	const body = JSON.parse((roa33.answer as Answer).text) as Record<string, unknown>;
	const ids = (body.features as Array<Record<string, unknown>>).map((feature) =>
		String((feature.properties as Record<string, unknown>).id),
	);
	expect(ids.length, 'features in the answer').toBe(Number(count));
	expect(sortedIds(items), 'the ids of the emitted items').toStrictEqual(ids.sort());
});

Then(
	/^a poll at (\S+) answered with (\S+) emits exactly the (\d+) alerts of scenario 5$/,
	async (state: State, instant: string, jsonFile: string, count: string) => {
		const roa33 = roa33Of(state);
		setClock(roa33, instant);
		roa33.answer = recordedAnswer(jsonFile);
		const result = await poll(roa33);
		expect(result.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		const items = expectCount(result, Number(count));
		const expected = newIds(jsonFile, 'test/fixtures/metalerts/ma-current-nofilter.json');
		expect(expected.length, 'alerts of scenario 5').toBe(Number(count));
		expect(sortedIds(items), 'the ids of the emitted items').toStrictEqual(expected);
	},
);

Then(
	/^their ids are exactly the ids of (\S+) that do not occur in (\S+)$/,
	(state: State, later: string, earlier: string) => {
		const items = emitted(lastPoll(roa33Of(state)));
		expect(sortedIds(items), 'the ids of the emitted items').toStrictEqual(newIds(later, earlier));
	},
);

Then(
	/^the item with id "([^"]*)" holds (?!a geometry )(.+)$/,
	(state: State, id: string, fields: string) => {
		const json = itemWithId(emitted(lastPoll(roa33Of(state))), id);
		for (const [name, value] of fieldValues(fields)) {
			expect(has(json, name), `the item holds a field named ${name}`).toBe(true);
			expect(json[name], `the value of ${name}`).toStrictEqual(value);
		}
	},
);

Then(
	/^the item with id "([^"]*)" holds a geometry of type "([^"]*)"$/,
	(state: State, id: string, type: string) => {
		const json = itemWithId(emitted(lastPoll(roa33Of(state))), id);
		expect(isObject(json.geometry), 'the item holds a geometry object').toBe(true);
		expect((json.geometry as Record<string, unknown>).type, 'the type of the geometry').toBe(type);
	},
);

Then(/^no item has a field named (.+)$/, (state: State, list: string) => {
	const items = emitted(lastPoll(roa33Of(state)));
	expect(items.length, 'items emitted').toBeGreaterThan(0);
	for (const name of listOf(list)) {
		items.forEach((item, index) => {
			expect(has(item.json, name), `emitted item ${index + 1} has a field named ${name}`).toBe(false);
		});
	}
});

Then(/^no item has id "([^"]*)", which both bodies contain$/, (state: State, id: string) => {
	const items = emitted(lastPoll(roa33Of(state)));
	expect(fixtureIds('test/fixtures/metalerts/ma-current-nofilter.json'), 'ids of the first body').toContain(id);
	expect(fixtureIds('test/fixtures/metalerts/ma-current-nofilter-ims.json'), 'ids of the second body').toContain(id);
	expect(
		items.filter((item) => item.json.id === id).length,
		`emitted items with id ${id}`,
	).toBe(0);
});
