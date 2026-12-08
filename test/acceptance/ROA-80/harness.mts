// Test support for the ROA-80 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A trigger session runs the MET Norway Weather Alert Trigger through
// its poll method, as a poll or as a manual run, with a fake poll context whose static data lasts
// for the whole session. The clock is vitest's fake Date. Nothing here reaches the network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	emptyAnswer,
	headerValues,
	isObject,
	newIds,
	Parameters,
	parseSettings,
	recordedAnswer,
	response,
	type Answer,
	type Item,
} from '../ROA-34/harness.mts';

export const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
export const noFilterImsFile = 'test/fixtures/metalerts/ma-current-nofilter-ims.json';
export const exampleEnFile = 'test/fixtures/metalerts/ma-example-en.json';
export const firstExampleId = '2.49.0.1.578.0.20240319110603.082';
export const feedLastModified = 'Thu, 03 Dec 2026 21:18:33 GMT';

export const unrecognisedPath = 'MET Norway does not recognise the request path';
export const unreadable = 'MET Norway sent a response that could not be read';

export type Mode = 'poll' | 'manual';

export interface Run {
	mode: Mode;
	// The options of each request, in the order sent.
	sent: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
}

// The described answers of the issue's table

const describedLastModified = 'Thu, 03 Dec 2026 21:34:00 GMT';
const htmlPage = '<!DOCTYPE html><html><head><title>MetAlerts</title></head><body></body></html>';
const documentation = 'https://api.met.no/weatherapi/metalerts/2.0/documentation';

function plainAnswer(statusCode: number, contentType: string, text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode,
		headers: {
			'content-type': contentType,
			'last-modified': describedLastModified,
			'content-length': String(body.length),
		},
		body,
		text,
	};
}

export const describedAnswers = {
	'an HTML page': () => plainAnswer(200, 'text/html; charset=utf-8', htmlPage),
	'a redirect to the documentation': () => emptyAnswer(302, { location: documentation, 'content-length': '0' }),
	'a body that is not JSON': () => plainAnswer(200, 'text/plain;charset=UTF-8', 'not json'),
} satisfies Record<string, () => Answer>;

export type DescribedName = keyof typeof describedAnswers;

export function described(name: string): Answer {
	expect(Object.keys(describedAnswers), `${name} is an answer of the issue's table`).toContain(name);
	return describedAnswers[name as DescribedName]();
}

// The trigger session

export class TriggerSession {
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown> = {};
	answer?: Answer;
	// The recorded file of the answer, when it has one.
	answerFile?: string;
	last?: Run;
	private fakeClock = false;

	/** Settings as "Language "no" and Include Alerts Active at Start off". */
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

	answerWith(answer: Answer, file?: string): void {
		this.answer = answer;
		this.answerFile = file;
	}

	/** A poll the scenario gives as having happened: one request, and no error. */
	async earlierPoll(instant: string, file: string): Promise<void> {
		this.setClock(instant);
		this.answerWith(recordedAnswer(file), file);
		const run = await this.run('poll');
		expect(run.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		expect(run.failure, `the poll at ${instant} stopped with an error`).toBeUndefined();
		this.answer = undefined;
		this.answerFile = undefined;
	}

	async poll(): Promise<Run> {
		this.last = await this.run('poll');
		return this.last;
	}

	async manual(): Promise<Run> {
		this.last = await this.run('manual');
		return this.last;
	}

	lastRun(): Run {
		expect(this.last, 'the trigger has not run').toBeDefined();
		return this.last as Run;
	}

	private async run(mode: Mode): Promise<Run> {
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
			id: 'roa80-trigger',
			name: triggerDisplayName,
			type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
		};

		const result: Run = { mode, sent: [] };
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
			getMode: () => (mode === 'manual' ? 'manual' : 'trigger'),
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
		// n8n saves static data as JSON, failed run or not, so only what survives JSON is kept.
		this.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
		return result;
	}
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? `${failure.constructor.name}: ${failure.message}` : String(failure);
}

export function expectNoFailure(run: Run): void {
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
}

export function expectRequestCount(run: Run, count: number): void {
	expect(run.sent.length, 'requests sent').toBe(count);
}

/** The If-Modified-Since of the only request: the value given, or none when undefined. */
export function expectIfModifiedSince(run: Run, value: string | undefined): void {
	expectRequestCount(run, 1);
	const values = headerValues(run.sent[0] as Record<string, unknown>, 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual(value === undefined ? [] : [value]);
}

/**
 * The run threw the error: "an input error" is a NodeOperationError that is not a NodeApiError,
 * "an API error" a NodeApiError. The message is exact and failure.cause is the cause.
 */
export function expectRaised(run: Run, kind: string, message: string, cause: string): void {
	expect(['an input error', 'an API error'], `${kind} is a kind of error`).toContain(kind);
	expect(run.failure, 'the run raised an error').toBeDefined();
	const failure = run.failure;
	if (kind === 'an input error') {
		expect(failure, `the error ${describeFailure(failure)}`).toBeInstanceOf(NodeOperationError);
		expect(failure instanceof NodeApiError, `the error ${describeFailure(failure)} is not an API error`).toBe(false);
	} else {
		expect(failure, `the error ${describeFailure(failure)}`).toBeInstanceOf(NodeApiError);
	}
	const error = failure as Error & { failure?: { cause?: unknown } };
	expect(error.message, 'the message of the error').toBe(message);
	expect(error.failure?.cause, 'the failure cause of the error').toBe(cause);
}

/** After a raised error: poll threw and gave no output. */
export function expectNothingAfterError(run: Run): void {
	expect(run.failure, 'the run raised an error').toBeDefined();
	expect(run.output, 'what the run resolved to').toBeUndefined();
}

/** Every item of every output the run resolved to. */
export function emitted(run: Run): Item[] {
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

/** Emits exactly the count items of the later file whose ids are not in the earlier file. */
export function expectNewItems(run: Run, count: number, later: string, earlier: string): void {
	const expected = newIds(later, earlier);
	expect(expected.length, `ids of ${later} not in ${earlier}`).toBe(count);
	const found = emitted(run);
	expect(found.length, 'items emitted').toBe(count);
	expect(found.map((item) => String(item.json.id)).sort(), 'the ids of the emitted items').toStrictEqual(expected);
}

/** A manual run returned count items, the first with the id, sample and source.fromStore given. */
export function expectSample(run: Run, count: number, id: string, sample: boolean, fromStore: boolean): void {
	expect(run.mode, 'the run is a manual run').toBe('manual');
	const found = emitted(run);
	expect(found.length, 'items returned').toBe(count);
	const json = (found[0] as Item).json;
	expect(json.id, 'the id of the item').toBe(id);
	expect(json.sample, 'the sample field of the item').toBe(sample);
	expect(isObject(json.source), 'the item has a source object').toBe(true);
	expect((json.source as Record<string, unknown>).fromStore, 'source.fromStore of the item').toBe(fromStore);
}
