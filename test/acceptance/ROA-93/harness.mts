// Test support for the ROA-93 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A trigger session runs the MET Norway Weather Alert Trigger through
// its poll method, in trigger mode for a poll and in manual mode for a manual run, with a fake poll
// context whose static data lasts for the whole session. The clock is vitest's fake Date. Nothing
// here reaches the network.

import { NodeApiError, NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	headerValues,
	isObject,
	newIds,
	Parameters,
	parseSettings,
	recordedAnswer,
	requestUrl,
	response,
	type Answer,
	type Item,
} from '../ROA-34/harness.mts';

export const exampleEnFile = 'test/fixtures/metalerts/ma-example-en.json';
export const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
export const noFilterImsFile = 'test/fixtures/metalerts/ma-current-nofilter-ims.json';
export const firstExampleId = '2.49.0.1.578.0.20240319110603.082';
export const apiBase = 'https://api.met.no/weatherapi';

export type Mode = 'trigger' | 'manual';

export interface Run {
	mode: Mode;
	// The options of each request, in the order sent.
	sent: Array<Record<string, unknown>>;
	output?: unknown;
	failure?: unknown;
}

// Answers

/** The first line of the body of each described failing answer, by status. */
const statusLines: Record<number, string> = {
	429: '429 Too Many Requests',
	502: '502 Bad Gateway',
	503: '503 Service Unavailable',
};

/** An answer as served for one request, built at the time of the request. */
export type Serve = () => Answer;

/** The recorded answer of a file: status and headers of its .meta.json, the body gzip-compressed. */
export function recorded(file: string): Serve {
	const answer = recordedAnswer(file);
	return () => answer;
}

/**
 * A described failing answer: the status, content-type text/plain, a Date equal to the clock at the
 * request, no other header, and a body of two lines, the status line and The backend did not answer.
 */
export function failing(status: number): Serve {
	const line = statusLines[status];
	expect(line, `a described answer with status ${status}`).toBeDefined();
	const text = `${line as string}\nThe backend did not answer`;
	return () => ({
		statusCode: status,
		headers: { 'content-type': 'text/plain', date: new Date().toUTCString() },
		body: Buffer.from(text, 'utf8'),
		text,
	});
}

// The trigger session

export class TriggerSession {
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown> = {};
	serve?: Serve;
	// The recorded file of the answer, when it has one.
	answerFile?: string;
	last?: Run;
	private fakeClock = false;

	/** Settings as Language "en". Include Alerts Active at Start is set off after them. */
	constructor(settings: string) {
		this.settings = [...parseSettings(settings), ['Include Alerts Active at Start', false]];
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

	/** The answer to every later request, until another is given. */
	answerWith(serve: Serve, file?: string): void {
		this.serve = serve;
		this.answerFile = file;
	}

	/** A poll the scenario gives as having happened: one request, and no error. */
	async earlierPoll(instant: string, file: string): Promise<void> {
		this.setClock(instant);
		this.answerWith(recorded(file), file);
		const run = await this.run('trigger');
		expect(run.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		expectNoFailure(run);
		this.serve = undefined;
		this.answerFile = undefined;
	}

	/** n8n polls the trigger. */
	async poll(): Promise<Run> {
		this.last = await this.run('trigger');
		return this.last;
	}

	/** The trigger runs in manual mode. */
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
			id: 'roa93-trigger',
			name: triggerDisplayName,
			type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
		};

		const result: Run = { mode, sent: [] };
		const serve = this.serve ?? failing(503);
		const send = async (options: unknown) => {
			result.sent.push(isObject(options) ? options : {});
			return response(serve());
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
		// n8n saves static data as JSON after every run, failed or not.
		this.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
		return result;
	}
}

/** Runs body in a new session, and puts the real clock back afterwards. */
export async function inSession(settings: string, body: (session: TriggerSession) => Promise<void>): Promise<void> {
	const session = new TriggerSession(settings);
	try {
		await body(session);
	} finally {
		session.end();
	}
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? failure.message : String(failure);
}

/** The run threw nothing. */
export function expectNoFailure(run: Run): void {
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
}

export function expectRequestCount(run: Run, count: number): void {
	expect(run.sent.length, 'requests sent').toBe(count);
}

function onlyRequest(run: Run): Record<string, unknown> {
	expectRequestCount(run, 1);
	return run.sent[0] as Record<string, unknown>;
}

/** Exactly one request, with exactly one If-Modified-Since equal to value, or none when undefined. */
export function expectIfModifiedSince(run: Run, value: string | undefined): void {
	const values = headerValues(onlyRequest(run), 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual(value === undefined ? [] : [value]);
}

/** Exactly one request, for the path and query given, as /metalerts/2.0/example.json?lang=no. */
export function expectRequestFor(run: Run, pathAndQuery: string): void {
	const url = requestUrl(onlyRequest(run));
	const [expectedPath, expectedQuery = ''] = pathAndQuery.split('?');
	const index = url.indexOf('?');
	expect(index < 0 ? url : url.slice(0, index), 'the address of the request').toBe(`${apiBase}${expectedPath}`);
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = query === '' ? [] : query.split('&');
	const expected = expectedQuery === '' ? [] : expectedQuery.split('&');
	expect([...pairs].sort(), 'the query of the request').toStrictEqual([...expected].sort());
}

/** A NodeApiError with the message and the failure cause given. */
export function expectApiError(run: Run, message: string, cause: string): void {
	expect(run.failure, 'the run raised an API error').toBeInstanceOf(NodeApiError);
	const error = run.failure as NodeApiError & { failure?: { cause?: unknown } };
	expect(error.message, 'the message of the error').toBe(message);
	expect(error.failure?.cause, 'the failure cause of the error').toBe(cause);
}

/** A NodeOperationError with exactly the message given. */
export function expectInputError(run: Run, message: string): void {
	expect(run.failure, 'the run raised an input error').toBeInstanceOf(NodeOperationError);
	expect((run.failure as NodeOperationError).message, 'the message of the error').toBe(message);
}

/** Every item of every output poll resolved to. Null gives no items. */
function items(run: Run): Item[] {
	expectNoFailure(run);
	if (run.output === null) {
		return [];
	}
	expect(Array.isArray(run.output), 'poll resolved to null or a list of outputs').toBe(true);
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

/** poll resolved to null or to outputs that hold no item. */
export function expectEmitsNothing(run: Run): void {
	expect(items(run).length, 'items emitted').toBe(0);
}

/** Emits exactly the count items of the later file whose ids are not in the earlier file. */
export function expectNewItems(run: Run, count: number, later: string, earlier: string): void {
	const expected = newIds(later, earlier);
	expect(expected.length, `ids of ${later} not in ${earlier}`).toBe(count);
	const found = items(run);
	expect(found.length, 'items emitted').toBe(count);
	expect(found.map((item) => String(item.json.id)).sort(), 'the ids of the emitted items').toStrictEqual(expected);
}

/**
 * A manual run returns 1 item with the id given and sample true, and, when fromStore is given,
 * source.fromStore equal to it.
 */
export function expectSample(run: Run, id: string, fromStore?: boolean): void {
	expect(run.mode, 'the run is a manual run').toBe('manual');
	const found = items(run);
	expect(found.length, 'items returned').toBe(1);
	const json = (found[0] as Item).json;
	expect(json.id, 'id').toBe(id);
	expect(json.sample, 'sample').toBe(true);
	if (fromStore !== undefined) {
		expect(isObject(json.source), 'the item holds a source object').toBe(true);
		expect((json.source as Record<string, unknown>).fromStore, 'source.fromStore').toBe(fromStore);
	}
}
