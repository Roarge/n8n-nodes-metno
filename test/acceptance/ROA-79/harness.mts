// Test support for the ROA-79 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A trigger session runs the MET Norway Weather Alert Trigger through
// its poll method with a fake poll context whose static data lasts for the whole session, with the
// settings of the trigger changed between polls. The clock is vitest's fake Date. Nothing here
// reaches the network.

import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	describedAnswer,
	fixtureIds,
	fixtureText,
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
	type Answer,
	type Item,
} from '../ROA-34/harness.mts';

export const marineFile = 'test/fixtures/metalerts/ma-current-en-marine.json';
export const englishFile = 'test/fixtures/metalerts/ma-current-en.json';
export const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
export const noFilterImsFile = 'test/fixtures/metalerts/ma-current-nofilter-ims.json';
export const currentAddress = 'https://api.met.no/weatherapi/metalerts/2.0/current.json';

export interface Run {
	// The options of each request, in the order sent.
	sent: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
}

// Answers

/** The recorded answer of a file: status and headers of its .meta.json, the body gzip-compressed. */
export function recorded(file: string): Answer {
	return recordedAnswer(file);
}

/**
 * The recorded answer of a file with another status, after checking that its .meta.json gives the
 * Last-Modified the scenario names.
 */
export function recordedWithStatus(file: string, status: number, lastModified: string): Answer {
	expect(recordedHeaders(file)['last-modified'], `the recorded Last-Modified of ${file}`).toBe(lastModified);
	return { ...recordedAnswer(file), statusCode: status };
}

/**
 * A described answer: the plain body of a recorded file, with the content type and the headers
 * given, and content-length. Header names are written in lower case.
 */
export function described(
	status: number,
	contentType: string,
	headers: Array<[string, string]>,
	file: string,
): Answer {
	const extra: Record<string, string> = { 'content-type': contentType };
	for (const [name, value] of headers) {
		extra[name.toLowerCase()] = value;
	}
	return describedAnswer(status, fixtureText(file), extra);
}

/** "Date "Thu, ...", Expires "Thu, ..."" as header names and values. */
export function headerPairs(text: string): Array<[string, string]> {
	const pairs: Array<[string, string]> = [];
	const pattern = /([A-Za-z-]+) "([^"]*)"(?:, |$)/y;
	let match: RegExpExecArray | null;
	while (pattern.lastIndex < text.length && (match = pattern.exec(text)) !== null) {
		pairs.push([match[1] as string, match[2] as string]);
	}
	expect(pattern.lastIndex, `the whole of ${text} is read as headers and values`).toBe(text.length);
	expect(pairs.length, `headers in ${text}`).toBeGreaterThan(0);
	return pairs;
}

// The trigger session

export class TriggerSession {
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown> = {};
	answer?: Answer;
	// The recorded file of the answer, when it has one.
	answerFile?: string;
	// True when MET has been given an answer that the next poll has not yet used.
	answerMustBeUsed = false;
	last?: Run;
	private fakeClock = false;

	/** Settings as "Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off". */
	constructor(settings: string) {
		this.settings = parseSettings(settings);
	}

	setClock(instant: string): void {
		expect(Number.isNaN(Date.parse(instant)), `${instant} is a time`).toBe(false);
		if (!this.fakeClock) {
			vi.useFakeTimers({ toFake: ['Date'] });
			this.fakeClock = true;
		}
		vi.setSystemTime(new Date(instant));
	}

	end(): void {
		if (this.fakeClock) {
			vi.useRealTimers();
			this.fakeClock = false;
		}
	}

	/** Changes one setting on the same trigger. The static data stays as it is. */
	change(displayName: string, value: string): void {
		const index = this.settings.findIndex(([name]) => name === displayName);
		if (index < 0) {
			this.settings.push([displayName, value]);
		} else {
			this.settings[index] = [displayName, value];
		}
	}

	answerWith(answer: Answer, file?: string): void {
		this.answer = answer;
		this.answerFile = file;
		this.answerMustBeUsed = true;
	}

	/** A poll the scenario gives as having happened: one request, and no error. */
	async earlierPoll(instant: string, file: string): Promise<void> {
		this.setClock(instant);
		this.answer = recorded(file);
		this.answerFile = file;
		const run = await this.run();
		expect(run.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		expect(run.failure, `the poll at ${instant} stopped with an error`).toBeUndefined();
		this.answer = undefined;
		this.answerFile = undefined;
	}

	/** n8n polls the trigger. The first poll after MET is given an answer must send one request. */
	async poll(): Promise<Run> {
		this.last = await this.run();
		const mustSend = this.answerMustBeUsed;
		this.answerMustBeUsed = false;
		if (mustSend) {
			expect(this.last.sent.length, 'requests sent by the poll that MET answers').toBe(1);
		}
		return this.last;
	}

	lastRun(): Run {
		expect(this.last, 'the trigger has not been polled').toBeDefined();
		return this.last as Run;
	}

	private async run(): Promise<Run> {
		const trigger = await loadAlertTrigger();
		const credential = await loadWeatherCredential();
		const properties = trigger.instance.description.properties;
		expect(Array.isArray(properties), 'the trigger description has no properties list').toBe(true);
		const parameters = new Parameters(properties as NodeProperty[]);
		for (const [displayName, given] of this.settings) {
			parameters.set(displayName, given);
		}
		expect(typeof trigger.instance.poll, 'the trigger has a poll method').toBe('function');

		const version = trigger.instance.description.version;
		const inode: INode = {
			id: 'roa79-trigger',
			name: triggerDisplayName,
			type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
		};

		const result: Run = { sent: [] };
		const answer = this.answer;
		const send = async (options: unknown) => {
			result.sent.push(isObject(options) ? options : {});
			if (answer === undefined) {
				throw new Error('The scenario gives MET no answer for this request');
			}
			return response(answer);
		};

		const staticData = this.staticData;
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
			getMode: () => 'trigger',
			getActivationMode: () => 'activate',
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
		// n8n saves static data as JSON, so only what survives JSON reaches the next poll.
		this.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
		return result;
	}
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? failure.message : String(failure);
}

export function expectNoFailure(run: Run): void {
	if (run.failure !== undefined) {
		expect.fail(`the poll stopped with an error: ${describeFailure(run.failure)}`);
	}
}

export function expectRequestCount(run: Run, count: number): void {
	expect(run.sent.length, 'requests sent').toBe(count);
}

export function onlyRequest(run: Run): Record<string, unknown> {
	expectRequestCount(run, 1);
	return run.sent[0] as Record<string, unknown>;
}

/** The address before the query of the only request, when given, and its exact query pairs. */
export function expectAddressAndQuery(run: Run, address: string | undefined, query: string): void {
	const url = requestUrl(onlyRequest(run));
	const index = url.indexOf('?');
	if (address !== undefined) {
		expect(index < 0 ? url : url.slice(0, index), 'the address of the request').toBe(address);
	}
	const text = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = text === '' ? [] : text.split('&');
	expect([...pairs].sort(), 'the query of the request').toStrictEqual(listOf(query).sort());
}

/** The If-Modified-Since of the only request: the value given, or none when undefined. */
export function expectIfModifiedSince(run: Run, value: string | undefined): void {
	const values = headerValues(onlyRequest(run), 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual(value === undefined ? [] : [value]);
}

/** Emitting nothing: poll resolved to null without throwing. */
export function expectNothing(run: Run): void {
	expectNoFailure(run);
	expect(run.output, 'what poll resolved to').toBeNull();
}

/** Every item of every output poll resolved to. */
export function emitted(run: Run): Item[] {
	expectNoFailure(run);
	expect(Array.isArray(run.output), 'poll resolved to a list of outputs').toBe(true);
	const found: Item[] = [];
	for (const output of run.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the poll is a list of items').toBe(true);
		found.push(...(output as Item[]));
	}
	found.forEach((item, index) => {
		expect(isObject(item?.json), `the json of item ${index + 1} is an object`).toBe(true);
	});
	return found;
}

/** Emits count items. Zero items means poll resolved to null without throwing. */
export function expectEmittedCount(run: Run, count: number): Item[] {
	if (count === 0) {
		expectNothing(run);
		return [];
	}
	const found = emitted(run);
	expect(found.length, 'items emitted').toBe(count);
	return found;
}

export function sortedIds(found: Item[]): string[] {
	return found.map((item) => String(item.json.id)).sort();
}

/** The emitted ids, as a set, are exactly the ids of the file. */
export function expectIdsOf(run: Run, file: string): void {
	expect(sortedIds(emitted(run)), `the ids of the emitted items against ${file}`).toStrictEqual(
		[...new Set(fixtureIds(file))].sort(),
	);
}

/** Emits exactly the count items of the later file whose ids are not in the earlier file. */
export function expectNewItems(run: Run, count: number, later: string, earlier: string): void {
	const expected = newIds(later, earlier);
	expect(expected.length, `ids of ${later} not in ${earlier}`).toBe(count);
	const found = expectEmittedCount(run, count);
	expect(sortedIds(found), 'the ids of the emitted items').toStrictEqual(expected);
}
