// Step definitions for test/acceptance/ROA-67/spacing.feature (R-REQ-04). See README.md in this
// directory for what the tests rely on.
//
// The node is set up as in test/acceptance/ROA-11: the steps keep their state in state.roa11, so
// the ROA-11 steps "the MET Norway Weather node with Resource ...", "two input items, ...",
// "exactly two requests are sent" and "the node outputs exactly two items, in input order", and
// the step "exactly one request is sent" of ROA-7 and ROA-8, work on it unchanged.
//
// The steps "the first request starts at 0 ms", "the second request starts no earlier than 700
// ms" and "at no moment are two requests waiting for an answer" are those of test/acceptance/ROA-8.
// They read state.roa8, which the runner below fills: each sent request carries its start time,
// state.roa8.mostWaiting holds the largest number of requests waiting for an answer at one
// moment, and state.roa8.paths holds one entry for each input item.
//
// The step "the node runs" is also defined by ROA-11 and, with priority 1, by ROA-21. It is
// defined here with priority 2. In the scenarios of this feature it runs the node on vitest's
// fake clock, starting at 0 ms, with the answer times the scenario gives. In every other
// scenario it does exactly what the ROA-21 definition does: the node runs on the real clock, every
// answer comes at once, and Continue On Fail is state.roa21.continueOnFail, else off. The runner
// is a copy of the ROA-21 runner with the fake clock added. Nothing here reaches the network.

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
} from '../ROA-11/package-loader.mts';

const contact = 'https://vaerlogg.no/kontakt';
const number = '(-?[0-9]+(?:\\.[0-9]+)?)';

// The fake clock runs for at most this long for the node to finish.
const clockLimitMs = 10_000;

// QuickPickle stops a step after state.config.stepTimeout, timed with the global setTimeout,
// which the fake clock takes over. As in ROA-8, the limit is raised for the scenarios that
// install the fake clock. A step that hangs in real time is still stopped by vitest.
const fakeClockStepTimeoutMs = 3_600_000;

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
	start?: number;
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

// The part of the ROA-8 state that its timing steps read. See test/acceptance/ROA-8.
interface Roa8Timing {
	sent?: unknown[];
	paths?: unknown[];
	waiting?: number;
	mostWaiting?: number;
}

// The answer times of this feature, in ms after the request starts.
interface Roa67 {
	delays: Map<number, number>;
	defaultDelay?: number;
}

interface State {
	roa11?: Roa11;
	roa8?: Roa8Timing;
	roa21?: { continueOnFail: boolean };
	roa67?: Roa67;
	config: { stepTimeout: number };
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

function roa67Of(state: State): Roa67 {
	roa11Of(state);
	state.roa67 ??= { delays: new Map() };
	return state.roa67;
}

// Recorded answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

// The body of the file with the status and headers of its .meta.json. The body is
// gzip-compressed when the recorded content-encoding is gzip, as in ROA-11.
function recordedAnswer(file: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as FixtureMeta;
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

function parsedFixture(name: string): unknown {
	return JSON.parse(readFileSync(repoFile(`test/fixtures/locationforecast/${name}`), 'utf8')) as unknown;
}

// The runner: a copy of the ROA-21 runner, with the fake clock for this feature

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

async function realYield(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}

// Runs the node. Without timing it does exactly what the ROA-21 runner does. With timing, the
// node runs on the fake clock from 0 ms and each answer comes the given time after its request
// starts.
async function runNode(state: State, continueOnFail: boolean, timing: Roa67 | undefined): Promise<void> {
	const roa11 = roa11Of(state);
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

	// The timing read by the ROA-8 steps, filled in the scenarios of this feature only.
	const roa8: Roa8Timing = {};
	if (timing !== undefined) {
		state.roa8 = roa8;
		roa8.sent = roa11.sent;
		roa8.paths = roa11.items.map((_item, index) => `item ${index}`);
		roa8.waiting = 0;
		roa8.mostWaiting = 0;
	}

	const send = async (helper: string, options: unknown): Promise<unknown> => {
		const index = roa11.sent.length;
		const recorded = (options ?? {}) as Record<string, unknown>;
		const entry: SentRequest = { helper, options: recorded };
		roa11.sent.push(entry);
		const answer =
			roa11.answers.get(index) ?? roa11.defaultAnswer ?? recordedAnswerFor(requestUrl(recorded));
		const response = {
			statusCode: answer.statusCode,
			statusMessage: '',
			headers: { ...answer.headers },
			body: Buffer.from(answer.body),
		};
		if (timing === undefined) {
			return response;
		}
		entry.start = Date.now();
		roa8.waiting = (roa8.waiting ?? 0) + 1;
		roa8.mostWaiting = Math.max(roa8.mostWaiting ?? 0, roa8.waiting);
		const delayMs = timing.delays.get(index) ?? timing.defaultDelay ?? 0;
		return await new Promise<unknown>((resolve) => {
			const answerNow = () => {
				roa8.waiting = (roa8.waiting ?? 1) - 1;
				resolve(response);
			};
			if (delayMs <= 0) {
				answerNow();
			} else {
				setTimeout(answerNow, delayMs);
			}
		});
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

	const execute = node.instance.execute as (this: unknown) => Promise<unknown>;
	if (timing === undefined) {
		try {
			roa11.output = await execute.call(context);
		} catch (failure) {
			roa11.failure = failure;
		}
		return;
	}

	// On the fake clock: start at 0 ms and move the clock on only while the node has nothing to do
	// but wait, until it has finished or the clock limit is reached.
	vi.useFakeTimers({
		now: 0,
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
	});
	state.config.stepTimeout = fakeClockStepTimeoutMs;
	try {
		let settled = false;
		execute.call(context).then(
			(output) => {
				roa11.output = output;
				settled = true;
			},
			(failure: unknown) => {
				roa11.failure = failure;
				settled = true;
			},
		);
		while (!settled && Date.now() < clockLimitMs) {
			await realYield();
			await vi.advanceTimersByTimeAsync(0);
			await realYield();
			if (settled) break;
			await vi.advanceTimersByTimeAsync(1);
		}
		expect(settled, `the node had not finished after ${clockLimitMs} ms on the clock`).toBe(true);
	} finally {
		vi.useRealTimers();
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

function startOf(roa11: Roa11, index: number, label: string): number {
	expect(roa11.sent.length, `the ${label} request was never sent`).toBeGreaterThan(index);
	const start = (roa11.sent[index] as SentRequest).start;
	expect(typeof start, `the start of the ${label} request was not recorded`).toBe('number');
	return start as number;
}

// Given

Given(
	/^Detail set to (Compact|Complete) and Output set to (Raw)$/,
	(state: State, detail: string, output: string) => {
		const roa11 = roa11Of(state);
		roa11.common.Detail = detail;
		roa11.common.Output = output;
	},
);

Given(/^Detail left at its default and Output set to (Raw)$/, (state: State, output: string) => {
	const roa11 = roa11Of(state);
	delete roa11.common.Detail;
	roa11.common.Output = output;
});

Given(
	new RegExp(`^one input item with Latitude ${number}, Longitude ${number} and Altitude ${number}$`),
	(state: State, latitude: string, longitude: string, altitude: string) => {
		roa11Of(state).items = [
			{ Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) },
		];
	},
);

Given(
	/^MET answers the (first|second) request with (test\/fixtures\/[^ ]+\.json) (\d+) ms after it starts$/,
	(state: State, which: string, file: string, ms: string) => {
		const index = which === 'first' ? 0 : 1;
		roa67Of(state).delays.set(index, Number(ms));
		roa11Of(state).answers.set(index, recordedAnswer(file));
	},
);

Given(
	/^MET answers with (test\/fixtures\/[^ ]+\.json) (\d+) ms after the request starts$/,
	(state: State, file: string, ms: string) => {
		roa67Of(state).defaultDelay = Number(ms);
		roa11Of(state).defaultAnswer = recordedAnswer(file);
	},
);

// When

// Also defined by test/acceptance/ROA-11 and ROA-21, see the note at the top of this file.
When(
	'the node runs',
	async (state: State) => {
		if (state.roa67 === undefined) {
			await runNode(state, state.roa21?.continueOnFail ?? false, undefined);
			return;
		}
		await runNode(state, false, state.roa67);
	},
	2,
);

// Then

Then(
	/^the second request starts no earlier than (\d+) ms after the first started$/,
	(state: State, ms: string) => {
		const roa11 = roa11Of(state);
		const first = startOf(roa11, 0, 'first');
		const second = startOf(roa11, 1, 'second');
		expect(second - first, 'time between the starts of the two requests').toBeGreaterThanOrEqual(Number(ms));
	},
);

Then(/^it starts at (\d+) ms$/, (state: State, ms: string) => {
	const roa11 = roa11Of(state);
	expect(roa11.sent.length, 'number of requests sent').toBe(1);
	expect(startOf(roa11, 0, 'only')).toBe(Number(ms));
});

Then(
	/^the data of the (first|second) item deep-equals the parsed JSON of ([a-z0-9-]+\.json)$/,
	(state: State, which: string, name: string) => {
		const items = outputItems(roa11Of(state));
		const index = which === 'first' ? 0 : 1;
		expect(items.length, 'number of output items').toBeGreaterThan(index);
		expect((items[index] as Item).json.data).toStrictEqual(parsedFixture(name));
	},
);

Then(
	/^the node outputs exactly one item, whose data deep-equals the parsed JSON of ([a-z0-9-]+\.json)$/,
	(state: State, name: string) => {
		const items = outputItems(roa11Of(state));
		expect(items.length, 'number of output items').toBe(1);
		expect((items[0] as Item).json.data).toStrictEqual(parsedFixture(name));
	},
);
