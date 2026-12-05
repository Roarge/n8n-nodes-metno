// Step definitions for test/acceptance/ROA-21/errors.feature (R-ER-01 to R-ER-07, R-ER-12).
// See README.md in this directory for what the tests rely on.
//
// Criteria 1 to 7 run the node through the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, which keeps its state in state.roa11 and runs with
// Continue On Fail off. The steps below fill that state before the run and read it afterwards.
//
// Criteria 8 to 10 need Continue On Fail, which the ROA-11 runner does not offer. They run the
// node with the runner below, a copy of the ROA-11 runner in which continueOnFail() gives the
// setting of the scenario. It keeps its state in state.roa11 in the same way, so the ROA-11 steps
// "MET answers the first request with ...", "MET answers the second request with ..." and
// "exactly two requests are sent", and the step "exactly one request is sent" of ROA-7, work on
// it unchanged.
//
// The step "the node runs" is also defined by ROA-11, so it is defined here with priority 1.
// Outside the scenarios of this feature it runs the copy with Continue On Fail off, exactly as
// the ROA-11 definition does. Nothing here reaches the network.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
}

type Settings = Record<string, string | number>;

// The state of the ROA-11 runner. See test/acceptance/ROA-11/forecast.steps.mts.
interface Roa11 {
	common: Settings;
	items: Settings[];
	answers: Map<number, Answer>;
	defaultAnswer?: Answer;
	sent: SentRequest[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface Roa21 {
	continueOnFail: boolean;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa21?: Roa21;
}

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		// Read by the shared step "exactly one request is sent" (test/acceptance/ROA-7 and ROA-8).
		state.roa8 = { sent: roa11.sent };
	}
	return state.roa11;
}

function roa21Of(state: State): Roa21 {
	state.roa21 ??= { continueOnFail: false };
	roa11Of(state);
	return state.roa21;
}

// Answers

const forecastCompactRaw: Settings = { Resource: 'Forecast', Operation: 'Get', Detail: 'Compact', Output: 'Raw' };

const reasons: Record<number, string> = {
	401: 'Unauthorized',
	403: 'Forbidden',
	404: 'Not Found',
	405: 'Method Not Allowed',
	422: 'Unprocessable Entity',
	429: 'Too Many Requests',
	500: 'Internal Server Error',
	502: 'Bad Gateway',
	503: 'Service Unavailable',
	504: 'Gateway Timeout',
};

// A described answer: status, Content-Type text/plain;charset=UTF-8, any extra header, and the
// lines of the body, each followed by a line break. The body is not compressed.
function describedAnswer(statusCode: number, lines: string[], extra: Record<string, string> = {}): Answer {
	const body = Buffer.from(lines.map((line) => `${line}\n`).join(''), 'utf8');
	return {
		statusCode,
		headers: {
			'content-type': 'text/plain;charset=UTF-8',
			...extra,
			'content-length': String(body.length),
		},
		body,
	};
}

function statusLine(status: number): string {
	return `${status} ${reasons[status] ?? ''}`.trim();
}

const answer403 = (): Answer =>
	describedAnswer(403, [statusLine(403)], { 'x-errorclass': 'IllegalUserAgent' });
const answer404 = (): Answer =>
	describedAnswer(404, [statusLine(404), 'No data available for the requested time and place'], {
		'x-errorclass': 'Nodata',
	});
const answer422 = (): Answer =>
	describedAnswer(
		422,
		[statusLine(422), 'The location is outside the geographic area supported by the product.'],
		{ 'x-errorclass': 'Outsidegeographicarea' },
	);
const answer429 = (): Answer => describedAnswer(429, [statusLine(429)]);
const answerServerFault = (status: number): Answer => describedAnswer(status, [statusLine(status)]);
const answerOther = (status: number): Answer =>
	describedAnswer(status, [statusLine(status), 'Request could not be served'], { 'x-errorclass': 'Validation' });

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaFileOf(file: string): string {
	return file.replace(/\.[a-z]+$/, '.meta.json');
}

// A recorded answer: the body of the file with the status and headers of its .meta.json. The
// body is gzip-compressed when the recorded content-encoding is gzip, as in ROA-11.
function recordedAnswer(file: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(metaFileOf(file)), 'utf8')) as FixtureMeta;
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// As in ROA-11: without an answer given by the scenario, a request gets the Locationforecast
// recording made for the same path and query, or 404 with an empty body.
function recordedAnswerFor(url: string): Answer {
	const dir = 'test/fixtures/locationforecast';
	for (const file of readdirSync(repoFile(dir))) {
		if (!file.endsWith('.meta.json')) {
			continue;
		}
		const meta = JSON.parse(readFileSync(repoFile(`${dir}/${file}`), 'utf8')) as FixtureMeta;
		const body = `${dir}/${file.replace(/\.meta\.json$/, '.json')}`;
		if (`https://api.met.no/weatherapi${meta.request.path}` === url && existsSync(repoFile(body))) {
			return recordedAnswer(body);
		}
	}
	return { statusCode: 404, headers: {}, body: Buffer.alloc(0) };
}

// The runner: a copy of the ROA-11 runner with Continue On Fail as a setting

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

function propertiesOf(node: LoadedNode): NodeProperty[] {
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	return properties as NodeProperty[];
}

function optionsOf(property: NodeProperty): Array<Record<string, unknown>> {
	expect(Array.isArray(property.options), `parameter ${String(property.displayName)} has no options`).toBe(true);
	return property.options as Array<Record<string, unknown>>;
}

class ItemParameters {
	private readonly values: Record<string, unknown> = {};

	constructor(private readonly properties: NodeProperty[]) {}

	set(name: string, value: unknown): void {
		this.values[name] = value;
	}

	has(name: string): boolean {
		return Object.prototype.hasOwnProperty.call(this.values, name);
	}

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

const settingOrder = ['Resource', 'Operation', 'Detail', 'Output', 'Latitude', 'Longitude', 'Altitude'];

async function runNode(roa11: Roa11, continueOnFail: boolean): Promise<void> {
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
		continueOnFail: () => continueOnFail,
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

// Reading the outcome

type Item = { json: Record<string, unknown> };

function outputItems(roa11: Roa11): Item[] {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa11.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of roa11.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		items.push(...(output as Item[]));
	}
	return items;
}

const ordinals: Record<string, number> = { first: 0, second: 1, third: 2 };

function outputItem(roa11: Roa11, ordinal: string): Item {
	const items = outputItems(roa11);
	const index = ordinals[ordinal] as number;
	expect(items.length, 'number of output items').toBeGreaterThan(index);
	return items[index] as Item;
}

interface ThrownError {
	message?: unknown;
	description?: unknown;
	failure?: { cause?: unknown; retryAfterMs?: unknown; resetsAtEpochMs?: unknown };
}

function thrown(roa11: Roa11): ThrownError {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	return roa11.failure as ThrownError;
}

function apiError(roa11: Roa11): ThrownError {
	const error = thrown(roa11);
	expect(error, 'the error is an API error (NodeApiError)').toBeInstanceOf(NodeApiError);
	return error;
}

function descriptionOf(roa11: Roa11): string {
	const description = apiError(roa11).description;
	expect(typeof description, 'the error has a description').toBe('string');
	return description as string;
}

function parsedBergen(): unknown {
	return JSON.parse(
		readFileSync(repoFile('test/fixtures/locationforecast/lf-compact-bergen.json'), 'utf8'),
	) as unknown;
}

// Items given as "Latitude a Longitude b" or "Latitude a Longitude b Altitude c", joined by ", then ".
function parseItems(list: string): Settings[] {
	return list.split(', then ').map((text) => {
		const match = new RegExp(`^Latitude ${number} Longitude ${number}(?: Altitude ${number})?$`).exec(text);
		expect(match, `input item ${text}`).not.toBeNull();
		const [, latitude, longitude, altitude] = match as RegExpExecArray;
		const item: Settings = { Latitude: Number(latitude), Longitude: Number(longitude) };
		if (altitude !== undefined) {
			item.Altitude = Number(altitude);
		}
		return item;
	});
}

// Given

Given(
	new RegExp(`^Forecast Get with Latitude ${number} and Longitude ${number}$`),
	(state: State, latitude: string, longitude: string) => {
		const roa11 = roa11Of(state);
		roa21Of(state);
		roa11.common = { ...forecastCompactRaw };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude) }];
	},
);

Given('Forecast Get with Continue On Fail on', (state: State) => {
	roa21Of(state).continueOnFail = true;
	roa11Of(state).common = { ...forecastCompactRaw };
});

Given('Forecast Get', (state: State) => {
	roa21Of(state);
	roa11Of(state).common = { ...forecastCompactRaw };
});

Given(/^(?:two|three) input items: (.+)$/, (state: State, list: string) => {
	roa11Of(state).items = parseItems(list);
});

Given(/^MET answers with (test\/fixtures\/[^ ]+\.txt)$/, (state: State, file: string) => {
	roa11Of(state).defaultAnswer = recordedAnswer(file);
});

Given(/^MET answers with the (403|404|422|429) response described above$/, (state: State, status: string) => {
	const make: Record<string, () => Answer> = {
		'403': answer403,
		'404': answer404,
		'422': answer422,
		'429': answer429,
	};
	roa11Of(state).defaultAnswer = (make[status] as () => Answer)();
});

Given(/^MET answers with status (502|503|504)$/, (state: State, status: string) => {
	roa11Of(state).defaultAnswer = answerServerFault(Number(status));
});

Given(/^MET answers with status (\d{3}) as described above$/, (state: State, status: string) => {
	roa11Of(state).defaultAnswer = answerOther(Number(status));
});

Given(
	/^MET answers the (first|second) request with the (403|429) response of scenario (?:2|5)$/,
	(state: State, which: string, status: string) => {
		roa11Of(state).answers.set(ordinals[which] as number, status === '403' ? answer403() : answer429());
	},
);

Given(
	/^MET answers the (first|second) request with status (502|503|504) as in scenario 6$/,
	(state: State, which: string, status: string) => {
		roa11Of(state).answers.set(ordinals[which] as number, answerServerFault(Number(status)));
	},
);

// When

// Also defined by test/acceptance/ROA-11, see the note at the top of this file.
When(
	'the node runs',
	async (state: State) => {
		const continueOnFail = state.roa21?.continueOnFail ?? false;
		await runNode(roa11Of(state), continueOnFail);
	},
	1,
);

When(/^the node runs with Continue On Fail (on|off)$/, async (state: State, setting: string) => {
	roa21Of(state).continueOnFail = setting === 'on';
	await runNode(roa11Of(state), setting === 'on');
});

// Then: the error of a single item, with Continue On Fail off

Then('the item fails with an API error', (state: State) => {
	apiError(roa11Of(state));
});

Then(
	/^the failure cause is (configuration-invalid|credential-invalid|rate-limited|temporarily-unavailable)$/,
	(state: State, cause: string) => {
		expect(apiError(roa11Of(state)).failure?.cause, 'failure cause').toBe(cause);
	},
);

Then('it has no failure cause', (state: State) => {
	expect(apiError(roa11Of(state)).failure?.cause, 'failure cause').toBeUndefined();
});

Then('the error carries no retry time', (state: State) => {
	const failure = apiError(roa11Of(state)).failure;
	expect(failure?.retryAfterMs, 'failure.retryAfterMs').toBeUndefined();
	expect(failure?.resetsAtEpochMs, 'failure.resetsAtEpochMs').toBeUndefined();
});

Then(/^the message is "([^"]*)"$/, (state: State, message: string) => {
	expect(apiError(roa11Of(state)).message, 'message').toBe(message);
});

Then(/^the description contains "(.*)"$/, (state: State, text: string) => {
	expect(descriptionOf(roa11Of(state)), 'description').toContain(text);
});

Then('the description names the Contact field and the MET Norway Weather API credential', (state: State) => {
	const description = descriptionOf(roa11Of(state));
	expect(description, 'description').toContain('Contact');
	expect(description, 'description').toContain('MET Norway Weather API');
});

// The wording of the advice is checked by review. The test checks that there is a description.
Then('the description advises against trying again soon', (state: State) => {
	expect(descriptionOf(roa11Of(state)).trim(), 'description').not.toBe('');
});

Then(
	/^the description names no area of coverage, containing none of "([^"]+)", "([^"]+)" or "([^"]+)"$/,
	(state: State, ...words: string[]) => {
		const description = descriptionOf(roa11Of(state));
		for (const word of words.slice(0, 3)) {
			expect(description, 'description').not.toContain(word);
		}
	},
);

// The wording is checked by review. The test checks that there is a description.
Then('the description tells the user to slow down and not to repeat the request at once', (state: State) => {
	expect(descriptionOf(roa11Of(state)).trim(), 'description').not.toBe('');
});

Then(/^the execution fails with the message "([^"]*)"$/, (state: State, message: string) => {
	expect(thrown(roa11Of(state)).message, 'message').toBe(message);
});

// Then: output items, with Continue On Fail on

Then(
	/^the (first|second|third) output item holds the parsed body of lf-compact-bergen\.json in data$/,
	(state: State, which: string) => {
		const item = outputItem(roa11Of(state), which);
		expect(item.json.data, 'data').toStrictEqual(parsedBergen());
	},
);

Then(/^the (first|second|third) output item is (\{.*\})$/, (state: State, which: string, json: string) => {
	const item = outputItem(roa11Of(state), which);
	expect(item.json, 'json of the item').toStrictEqual(JSON.parse(json) as unknown);
});

Then(/^each of the three output items is (\{.*\})$/, (state: State, json: string) => {
	const items = outputItems(roa11Of(state));
	expect(items.length, 'number of output items').toBe(3);
	for (const item of items) {
		expect(item.json, 'json of the item').toStrictEqual(JSON.parse(json) as unknown);
	}
});
