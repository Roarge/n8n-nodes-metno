// Step definitions for test/acceptance/ROA-34/trigger.feature (R-TR-05 to R-TR-08) and
// test/acceptance/ROA-34/examples.feature (R-AL-10). See README.md in this directory.
//
// The trigger is found as in ROA-33 and run through its poll method with a fake poll context, in
// trigger mode for a poll and in manual mode for a manual run. Its static data lives for the whole
// scenario and goes through JSON after each run, as n8n saves it. The action node is found as in
// ROA-11 and run once through execute. The clock is vitest's fake Date. Nothing here reaches the
// network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { After, Given, Then, When, type DataTable } from 'quickpickle';
import { expect, vi } from 'vitest';
import {
	loadWeatherCredential,
	loadWeatherNode,
	type NodeProperty,
} from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName, type LoadedTrigger } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	describedAnswer,
	emptyAnswer,
	expectFieldText,
	expectRequest,
	fixtureFeatures,
	fixtureIds,
	fixtureText,
	has,
	headerValues,
	isObject,
	listOf,
	newIds,
	Parameters,
	parseSettings,
	recordedAnswer,
	recordedHeaders,
	requestUrl,
	response,
	tableRows,
	type Answer,
	type Item,
} from './harness.mts';

interface Run {
	kind: 'poll' | 'manual' | 'node';
	// The options of each request, in the order sent.
	sent: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
}

interface Roa34 {
	// Trigger settings as the scenario gives them, by display name, in order.
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown>;
	answer?: Answer;
	// The recorded file of the answer, when it has one.
	answerFile?: string;
	// True when the scenario says MET answers, so the next run must send exactly one request.
	answerMustBeUsed: boolean;
	// True when a step has checked that the last poll raised an error.
	failureChecked: boolean;
	last?: Run;
	trigger?: LoadedTrigger;
	fakeClock: boolean;
	// Settings of the action node.
	nodeSettings: Array<[string, string]>;
	output?: string;
}

interface State {
	roa34?: Roa34;
}

function roa34Of(state: State): Roa34 {
	state.roa34 ??= {
		settings: [],
		staticData: {},
		answerMustBeUsed: false,
		failureChecked: false,
		fakeClock: false,
		nodeSettings: [],
	};
	return state.roa34;
}

// The clock

function setClock(roa34: Roa34, instant: string): void {
	expect(Number.isNaN(Date.parse(instant)), `${instant} is a time`).toBe(false);
	if (!roa34.fakeClock) {
		vi.useFakeTimers({ toFake: ['Date'] });
		roa34.fakeClock = true;
	}
	vi.setSystemTime(new Date(instant));
}

After(async (state: State) => {
	if (state.roa34?.fakeClock === true) {
		vi.useRealTimers();
		state.roa34.fakeClock = false;
	}
});

function setAnswer(roa34: Roa34, answer: Answer, file?: string): void {
	roa34.answer = answer;
	roa34.answerFile = file;
	roa34.answerMustBeUsed = true;
}

// Running the trigger

async function triggerOf(roa34: Roa34): Promise<LoadedTrigger> {
	roa34.trigger ??= await loadAlertTrigger();
	return roa34.trigger;
}

async function runTrigger(roa34: Roa34, mode: 'trigger' | 'manual'): Promise<Run> {
	const trigger = await triggerOf(roa34);
	const credential = await loadWeatherCredential();
	const properties = trigger.instance.description.properties;
	expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
	const parameters = new Parameters(properties as NodeProperty[]);
	for (const [displayName, given] of roa34.settings) {
		parameters.set(displayName, given);
	}
	expect(typeof trigger.instance.poll, 'the trigger has a poll method').toBe('function');

	const version = trigger.instance.description.version;
	const inode: INode = {
		id: 'roa34-trigger',
		name: triggerDisplayName,
		type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
		typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
		position: [0, 0],
		parameters: parameters.all() as INode['parameters'],
	};

	const result: Run = { kind: mode === 'manual' ? 'manual' : 'poll', sent: [] };
	const answer = roa34.answer;
	const send = async (options: unknown) => {
		result.sent.push(isObject(options) ? options : {});
		if (answer === undefined) {
			throw new Error('The scenario gives MET no answer for this request');
		}
		return response(answer);
	};

	const staticData = roa34.staticData;
	const context = {
		getNode: () => inode,
		getNodeParameter: (name: string, ...rest: unknown[]) => parameters.get(name, rest),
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
		getMode: () => mode,
		getActivationMode: () => (mode === 'manual' ? 'manual' : 'activate'),
		getTimezone: () => 'UTC',
		logger: { debug() {}, info() {}, warn() {}, error() {} },
		helpers: {
			httpRequest: async (options: unknown) => send(options),
			httpRequestWithAuthentication: async (_type: string, options: unknown) => send(options),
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
	// n8n saves static data as JSON, so only what survives JSON reaches the next run.
	roa34.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
	return result;
}

// A run the scenario gives as having happened: it sent one request and did not fail.
async function earlierRun(roa34: Roa34, mode: 'trigger' | 'manual', instant: string, answer: Answer): Promise<void> {
	setClock(roa34, instant);
	roa34.answer = answer;
	const result = await runTrigger(roa34, mode);
	expect(result.sent.length, `requests sent by the run at ${instant}`).toBe(1);
	expect(result.failure, `the run at ${instant} stopped with an error`).toBeUndefined();
	roa34.answer = undefined;
	roa34.answerFile = undefined;
}

async function runTriggerNow(roa34: Roa34, mode: 'trigger' | 'manual'): Promise<void> {
	roa34.failureChecked = false;
	roa34.last = await runTrigger(roa34, mode);
	// The check applies to the first run after the answer is given, not to later runs.
	const mustSend = roa34.answerMustBeUsed;
	roa34.answerMustBeUsed = false;
	if (mustSend) {
		expect(roa34.last.sent.length, 'requests sent by the run that MET answers').toBe(1);
	}
}

// Running the action node

async function runNode(roa34: Roa34): Promise<Run> {
	vi.useRealTimers();
	roa34.fakeClock = false;
	const node = await loadWeatherNode();
	const credential = await loadWeatherCredential();
	expect(typeof node.instance.execute, 'the node has no execute method').toBe('function');
	const properties = node.instance.description.properties;
	expect(Array.isArray(properties), 'the node description has no properties list').toBe(true);
	const parameters = new Parameters(properties as NodeProperty[], new Set(['Resource', 'Operation', 'Output']));
	parameters.set('Resource', 'Weather Alert');
	parameters.set('Operation', 'Get Examples');
	if (roa34.output !== undefined) {
		parameters.set('Output', roa34.output);
	}
	for (const [displayName, given] of roa34.nodeSettings) {
		parameters.set(displayName, given);
	}

	const version = node.instance.description.version;
	const inode: INode = {
		id: 'roa34-node',
		name: 'MET Norway Weather',
		type: `n8n-nodes-metno.${String(node.instance.description.name)}`,
		typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
		position: [0, 0],
		parameters: parameters.all() as INode['parameters'],
		credentials: { [credential.name]: { id: '1', name: 'MET Norway Weather API account' } },
	};
	const staticData: Record<string, Record<string, unknown>> = {};
	const result: Run = { kind: 'node', sent: [] };
	const answer = roa34.answer;
	const send = async (options: unknown) => {
		result.sent.push(isObject(options) ? options : {});
		if (answer === undefined) {
			throw new Error('The scenario gives MET no answer for this request');
		}
		return response(answer);
	};

	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => inode,
		getNodeParameter: (name: string, itemIndex: number, ...rest: unknown[]) => {
			if (itemIndex !== 0) {
				throw new Error(`No input item ${itemIndex}`);
			}
			return parameters.get(name, rest);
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
		result.output = await (node.instance.execute as (this: unknown) => Promise<unknown>).call(context);
	} catch (failure) {
		result.failure = failure;
	}
	return result;
}

// Reading a run

function lastRun(roa34: Roa34): Run {
	expect(roa34.last, 'nothing has run').toBeDefined();
	return roa34.last as Run;
}

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? failure.message : String(failure);
}

function expectNoFailure(run: Run): void {
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
}

// Emitting nothing means poll resolves to null without throwing.
function expectNothing(run: Run): void {
	expectNoFailure(run);
	expect(run.output, 'what poll resolved to').toBeNull();
}

function items(run: Run): Item[] {
	expectNoFailure(run);
	expect(Array.isArray(run.output), 'the run resolved to a list of outputs').toBe(true);
	const found: Item[] = [];
	for (const output of run.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the run is a list of items').toBe(true);
		found.push(...(output as Item[]));
	}
	found.forEach((item, index) => {
		expect(isObject(item?.json), `the json of item ${index + 1} is an object`).toBe(true);
	});
	return found;
}

function expectCount(run: Run, count: number): Item[] {
	if (count === 0 && run.kind === 'poll') {
		expectNothing(run);
		return [];
	}
	const found = items(run);
	expect(found.length, 'items').toBe(count);
	return found;
}

function onlyRequest(run: Run): Record<string, unknown> {
	expect(run.sent.length, 'requests sent').toBe(1);
	return run.sent[0] as Record<string, unknown>;
}

function expectIfModifiedSince(run: Run, value: string): void {
	const values = headerValues(onlyRequest(run), 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual([value]);
}

function sortedIds(found: Item[]): string[] {
	return found.map((item) => String(item.json.id)).sort();
}

// "Last-Modified "Thu, ..."", or several such pairs, as header names and values.
function headerPairs(text: string): Array<[string, string]> {
	const pairs: Array<[string, string]> = [];
	const pattern = /([A-Za-z-]+) "([^"]*)"(?:, |$)/y;
	let match: RegExpExecArray | null;
	while (pattern.lastIndex < text.length && (match = pattern.exec(text)) !== null) {
		pairs.push([match[1] as string, match[2] as string]);
	}
	expect(pattern.lastIndex, `the whole of ${text} is read as headers and values`).toBe(text.length);
	expect(pairs.length).toBeGreaterThan(0);
	return pairs;
}

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, async (state: State, text: string) => {
	const roa34 = roa34Of(state);
	const history = / whose polls at (\S+) and (\S+) were answered as in scenario 1$/.exec(text);
	let list = history === null ? text : text.slice(0, history.index);
	const empty = / and empty static data$/.exec(list);
	if (empty !== null) {
		list = list.slice(0, empty.index);
		roa34.staticData = {};
	}
	roa34.settings = parseSettings(list);
	if (history !== null) {
		await earlierRun(
			roa34,
			'trigger',
			history[1] as string,
			recordedAnswer('test/fixtures/metalerts/ma-current-nofilter.json'),
		);
		await earlierRun(
			roa34,
			'trigger',
			history[2] as string,
			recordedAnswer('test/fixtures/metalerts/ma-current-nofilter-ims.json'),
		);
	}
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	setClock(roa34Of(state), instant);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await earlierRun(roa34Of(state), 'trigger', instant, recordedAnswer(file));
});

Given(
	/^at (\S+) it ran in manual mode and MET answered the example request with status (\d+) and the body of (\S+)$/,
	async (state: State, instant: string, status: string, file: string) => {
		await earlierRun(roa34Of(state), 'manual', instant, describedAnswer(Number(status), fixtureText(file)));
	},
);

// What MET answers

Given(
	/^MET answers with the recorded response (\S+) and the headers of its \.meta\.json \((.+)\)$/,
	(state: State, file: string, list: string) => {
		const headers = recordedHeaders(file);
		for (const [name, value] of headerPairs(list)) {
			expect(headers[name.toLowerCase()], `the recorded ${name} of ${file}`).toBe(value);
		}
		setAnswer(roa34Of(state), recordedAnswer(file), file);
	},
);

Given(
	/^MET answers with the recorded response (\S+) \(status (\d+)(?:, (\d+) features)?\)$/,
	(state: State, file: string, status: string, features: string | null | undefined) => {
		const answer = recordedAnswer(file);
		expect(answer.statusCode, `the recorded status of ${file}`).toBe(Number(status));
		if (typeof features === 'string') {
			expect(fixtureFeatures(file).length, `features in ${file}`).toBe(Number(features));
		}
		setAnswer(roa34Of(state), answer, file);
	},
);

Given(
	/^MET answers with status (\d+), an empty body, Date "([^"]*)" and Expires "([^"]*)"$/,
	(state: State, status: string, date: string, expires: string) => {
		setAnswer(roa34Of(state), emptyAnswer(Number(status), { date, expires }));
	},
);

Given(
	/^MET answers with status (\d+), content type application\/json, Last-Modified "([^"]*)" and the body of (\S+)$/,
	(state: State, status: string, lastModified: string, file: string) => {
		setAnswer(
			roa34Of(state),
			describedAnswer(Number(status), fixtureText(file), { 'last-modified': lastModified }),
			file,
		);
	},
);

Given(/^MET answers with status (\d+) and an empty body$/, (state: State, status: string) => {
	setAnswer(roa34Of(state), emptyAnswer(Number(status)));
});

Given(
	/^MET answers the feed request with status (\d+), content type application\/json and the body of (\S+)$/,
	(state: State, status: string, file: string) => {
		setAnswer(roa34Of(state), describedAnswer(Number(status), fixtureText(file)), file);
	},
);

Given(
	/^MET answers with status (\d+), content type application\/json and the body (\{.*\})$/,
	(state: State, status: string, body: string) => {
		setAnswer(roa34Of(state), describedAnswer(Number(status), body));
	},
);

// Runs

When('n8n polls the trigger', async (state: State) => {
	await runTriggerNow(roa34Of(state), 'trigger');
});

When(/^the trigger runs in manual mode(?: again)?$/, async (state: State) => {
	await runTriggerNow(roa34Of(state), 'manual');
});

// Requests

Then('the request carries no If-Modified-Since header', (state: State) => {
	const values = headerValues(onlyRequest(lastRun(roa34Of(state))), 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual([]);
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(roa34Of(state)), value);
});

Then(/^(no|one) request is sent$/, (state: State, how: string) => {
	expect(lastRun(roa34Of(state)).sent.length, 'requests sent').toBe(how === 'one' ? 1 : 0);
});

Then(/^one request is sent, carrying If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(roa34Of(state)), value);
});

Then(/^it sends one GET request to "([^"]*)"$/, (state: State, address: string) => {
	expectRequest(onlyRequest(lastRun(roa34Of(state))), address);
});

Then(/^the query holds exactly ([^\s,]+)$/, (state: State, pair: string) => {
	const url = requestUrl(onlyRequest(lastRun(roa34Of(state))));
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = query === '' ? [] : query.split('&');
	expect(pairs.sort(), 'the query of the request').toStrictEqual(listOf(pair).sort());
});

// Errors

Then(
	/^the poll raises an API error with message "([^"]*)" and failure cause (\S+)$/,
	(state: State, message: string, cause: string) => {
		const roa34 = roa34Of(state);
		const run = lastRun(roa34);
		expect(run.failure, 'the poll raised an error').toBeInstanceOf(NodeApiError);
		const error = run.failure as NodeApiError & { failure?: { cause?: unknown } };
		expect(error.message, 'the message of the error').toBe(message);
		expect(error.failure?.cause, 'the failure cause of the error').toBe(cause === 'none' ? undefined : cause);
		roa34.failureChecked = true;
	},
);

// What the trigger emits

Then('the trigger emits nothing and raises nothing', (state: State) => {
	expectNothing(lastRun(roa34Of(state)));
});

// After a poll whose error a step has checked, emitting nothing means the poll gave no items.
// Otherwise it means poll resolved to null without throwing.
Then('the trigger emits nothing', (state: State) => {
	const roa34 = roa34Of(state);
	const run = lastRun(roa34);
	if (roa34.failureChecked && run.failure !== undefined) {
		expect(run.output, 'output of the failed poll').toBeUndefined();
		return;
	}
	expectNothing(run);
});

Then(/^it emits (\d+) items$/, (state: State, count: string) => {
	const run = lastRun(roa34Of(state));
	expect(run.kind, 'the run is a poll').toBe('poll');
	expectCount(run, Number(count));
});

Then(
	/^it emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		const roa34 = roa34Of(state);
		expect(roa34.answerFile, 'the answer of the poll is a recorded file').toBeDefined();
		const expected = newIds(roa34.answerFile as string, earlier);
		expect(expected.length, `ids of ${String(roa34.answerFile)} not in ${earlier}`).toBe(Number(count));
		const found = expectCount(lastRun(roa34), Number(count));
		expect(sortedIds(found), 'the ids of the emitted items').toStrictEqual(expected);
	},
);

// What a manual run returns

Then(/^it returns (\d+) items?$/, (state: State, count: string) => {
	const run = lastRun(roa34Of(state));
	expect(run.kind, 'the run is a manual run').toBe('manual');
	expectCount(run, Number(count));
});

Then('the item holds:', (state: State, table: DataTable) => {
	const run = lastRun(roa34Of(state));
	const [item] = expectCount(run, 1) as [Item];
	for (const [field, value] of tableRows(table)) {
		expectFieldText(item.json, field, value);
	}
});

Then('sample is the boolean true', (state: State) => {
	const [item] = expectCount(lastRun(roa34Of(state)), 1) as [Item];
	expect(item.json.sample, 'sample').toBe(true);
});

Then(
	/^it returns 1 item with id "([^"]*)", sample true and source\.fromStore true$/,
	(state: State, id: string) => {
		const run = lastRun(roa34Of(state));
		expect(run.kind, 'the run is a manual run').toBe('manual');
		const [item] = expectCount(run, 1) as [Item];
		expect(item.json.id, 'id').toBe(id);
		expect(item.json.sample, 'sample').toBe(true);
		expect(isObject(item.json.source), 'the item holds a source object').toBe(true);
		expect((item.json.source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(true);
	},
);

// The action node

Given(
	/^the Weather Alert resource with operation Get Examples( and Output Simplified)?$/,
	(state: State, output: string | null | undefined) => {
		const roa34 = roa34Of(state);
		roa34.nodeSettings = [];
		roa34.output = typeof output === 'string' ? 'Simplified' : undefined;
	},
);

Given(/^Language "([^"]*)"$/, (state: State, language: string) => {
	roa34Of(state).nodeSettings.push(['Language', language]);
});

When('the node runs for one input item', async (state: State) => {
	const roa34 = roa34Of(state);
	roa34.last = await runNode(roa34);
	const mustSend = roa34.answerMustBeUsed;
	roa34.answerMustBeUsed = false;
	if (mustSend) {
		expect(roa34.last.sent.length, 'requests sent by the run that MET answers').toBe(1);
	}
});

function nodeItems(roa34: Roa34): Item[] {
	const run = lastRun(roa34);
	expect(run.kind, 'the run is a run of the action node').toBe('node');
	return items(run);
}

Then(/^it outputs (\d+) items, one per feature, in MET's order$/, (state: State, count: string) => {
	const roa34 = roa34Of(state);
	const found = nodeItems(roa34);
	expect(found.length, 'items').toBe(Number(count));
	expect(roa34.answerFile, 'the answer is a recorded file').toBeDefined();
	const ids = fixtureIds(roa34.answerFile as string);
	expect(ids.length, 'features in the answer').toBe(Number(count));
	expect(
		found.map((item) => item.json.id),
		'the ids of the items in order',
	).toStrictEqual(ids);
});

Then('the third item holds:', (state: State, table: DataTable) => {
	const found = nodeItems(roa34Of(state));
	expect(found.length, 'items').toBeGreaterThanOrEqual(3);
	const json = (found[2] as Item).json;
	for (const [field, value] of tableRows(table)) {
		expectFieldText(json, field, value);
	}
});

Then(/^the third item holds county (\[.*\])$/, (state: State, list: string) => {
	const found = nodeItems(roa34Of(state));
	expect(found.length, 'items').toBeGreaterThanOrEqual(3);
	const json = (found[2] as Item).json;
	expect(has(json, 'county'), 'the item holds a field named county').toBe(true);
	expect(json.county, 'county').toStrictEqual(JSON.parse(list) as unknown);
});

Then(/^no item has a field named (.+)$/, (state: State, list: string) => {
	const found = nodeItems(roa34Of(state));
	expect(found.length, 'items').toBeGreaterThan(0);
	for (const name of listOf(list)) {
		found.forEach((item, index) => {
			expect(has(item.json, name), `item ${index + 1} has a field named ${name}`).toBe(false);
		});
	}
});
