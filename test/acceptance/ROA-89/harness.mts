// Test support for the ROA-89 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A scenario runs either one MET Norway Weather node, through the
// session of test/acceptance/ROA-87/harness.mts, or one MET Norway Weather Alert Trigger, through
// the session of test/acceptance/ROA-80/harness.mts. Both keep their static data as JSON from one
// run to the next, failed or not. This file adds the answers of the issue's table, a common view of
// a run and the checks of this issue. Nothing here reaches the network.

import { NodeOperationError } from 'n8n-workflow';
import { expect } from 'vitest';
import {
	emptyAnswer,
	expectRequest,
	headerValues,
	isObject,
	newIds,
	recordedAnswer as recordedTriggerAnswer,
	type Answer as TriggerAnswer,
} from '../ROA-34/harness.mts';
import { TriggerSession, type Run as TriggerRun } from '../ROA-80/harness.mts';
import {
	recordedAnswer as recordedNodeAnswer,
	WeatherSession,
	type Answer as NodeAnswer,
	type NodeKind,
	type Responder,
	type Run as NodeRun,
} from '../ROA-87/harness.mts';

export { scenarioTimeoutMs } from '../ROA-87/harness.mts';

export const bergenFile = 'test/fixtures/locationforecast/lf-compact-bergen.json';
export const noFilterFile = 'test/fixtures/metalerts/ma-current-nofilter.json';
export const noFilterImsFile = 'test/fixtures/metalerts/ma-current-nofilter-ims.json';
export const exampleEnFile = 'test/fixtures/metalerts/ma-example-en.json';
export const firstExampleId = '2.49.0.1.578.0.20240319110603.082';

const minuteMs = 60_000;

// The described answers of the issue's table: an empty body, content-length 0 and the headers named,
// a Date equal to the clock and an Expires the given minutes later where the table gives them.

export const describedNames = [
	'a 204',
	'a 204 that expires in 20 minutes',
	'a 204 that expires in 1 minute',
	'a 304',
] as const;

export type DescribedName = (typeof describedNames)[number];

function describedParts(name: string, now: number): { statusCode: number; headers: Record<string, string> } {
	expect(describedNames as readonly string[], `${name} is an answer of the issue's table`).toContain(name);
	const expiresIn: Record<string, number | undefined> = {
		'a 204': undefined,
		'a 204 that expires in 20 minutes': 20,
		'a 204 that expires in 1 minute': 1,
		'a 304': 30,
	};
	const minutes = expiresIn[name];
	const headers: Record<string, string> = {};
	if (minutes !== undefined) {
		headers.date = new Date(now).toUTCString();
		headers.expires = new Date(now + minutes * minuteMs).toUTCString();
	}
	headers['content-length'] = '0';
	return { statusCode: name === 'a 304' ? 304 : 204, headers };
}

// A common view of one run of the node or the trigger.

export interface Outcome {
	/** The options of each request, in the order sent. */
	requests: Array<Record<string, unknown>>;
	/** False only when a run of the node did not end. */
	settled: boolean;
	output?: unknown;
	failure?: unknown;
}

function nodeOutcome(run: NodeRun): Outcome {
	return {
		requests: run.requests.map((request) => request.options),
		settled: run.settled,
		output: run.output,
		failure: run.failure,
	};
}

function triggerOutcome(run: TriggerRun): Outcome {
	return { requests: run.sent, settled: true, output: run.output, failure: run.failure };
}

/**
 * The node or the trigger of one scenario, its clock and MET's answer. The answer given stays the
 * answer to every later request until another is given.
 */
export class Roa89Scenario {
	node?: WeatherSession;
	trigger?: TriggerSession;
	private triggerLanguage?: string;
	private clock?: string;
	private nodeResponder?: Responder;
	private last?: Outcome;

	/** A Forecast or Weather Alert node with an empty store. */
	useNode(kind: string): void {
		expect(['Forecast', 'Weather Alert'], `${kind} is a kind of node of the issue`).toContain(kind);
		this.end();
		this.node = new WeatherSession(kind as NodeKind);
		this.node.staticData = '{}';
	}

	/** The trigger with settings such as "Language "no" and Include Alerts Active at Start off". */
	useTrigger(settings: string): void {
		this.end();
		this.trigger = new TriggerSession(settings);
		const language = this.trigger.settings.find(([displayName]) => displayName === 'Language');
		expect(typeof language?.[1], 'the trigger is given a Language').toBe('string');
		this.triggerLanguage = language?.[1] as string;
	}

	/** Ends the fake clock of the trigger, if any. */
	end(): void {
		this.trigger?.end();
	}

	setClock(instant: string): void {
		expect(Number.isNaN(Date.parse(instant)), `${instant} is a time`).toBe(false);
		this.clock = instant;
		this.trigger?.setClock(instant);
	}

	/** An earlier poll of the trigger: exactly one request, answered with the file, and no error. */
	async earlierPoll(instant: string, file: string): Promise<void> {
		const trigger = this.triggerOf();
		this.clock = instant;
		await trigger.earlierPoll(instant, file);
	}

	answerRecorded(file: string): void {
		if (this.trigger !== undefined) {
			this.trigger.answerWith(recordedTriggerAnswer(file), file);
		} else {
			expect(this.node, 'the scenario has a node or a trigger').toBeDefined();
			this.nodeResponder = recordedNodeAnswer(file);
		}
	}

	answerDescribed(name: string): void {
		if (this.trigger !== undefined) {
			expect(this.clock, 'the scenario has set the clock before the answer').toBeDefined();
			const parts = describedParts(name, Date.parse(this.clock as string));
			const answer: TriggerAnswer = emptyAnswer(parts.statusCode, parts.headers);
			this.trigger.answerWith(answer);
		} else {
			expect(this.node, 'the scenario has a node or a trigger').toBeDefined();
			describedParts(name, 0);
			// Built when the request is sent, so that Date is the clock of that run.
			this.nodeResponder = (): NodeAnswer => {
				const parts = describedParts(name, Date.now());
				return { statusCode: parts.statusCode, headers: parts.headers, body: Buffer.alloc(0) };
			};
		}
	}

	/** The node runs once at the clock with one input item. */
	async runNode(): Promise<Outcome> {
		expect(this.node, 'the scenario has a node').toBeDefined();
		expect(this.clock, 'the scenario has set the clock').toBeDefined();
		expect(this.nodeResponder, 'the scenario has given an answer').toBeDefined();
		const run = await (this.node as WeatherSession).run(this.clock as string, this.nodeResponder as Responder);
		this.last = nodeOutcome(run);
		return this.last;
	}

	/** n8n polls the trigger. Every request must be for the alert feed in the trigger's language. */
	async poll(): Promise<Outcome> {
		const run = await this.triggerOf().poll();
		this.last = triggerOutcome(run);
		this.expectTriggerAddress('https://api.met.no/weatherapi/metalerts/2.0/current.json');
		return this.last;
	}

	/** The trigger runs in manual mode. Every request must be for the example alerts in its language. */
	async manual(): Promise<Outcome> {
		const run = await this.triggerOf().manual();
		this.last = triggerOutcome(run);
		this.expectTriggerAddress('https://api.met.no/weatherapi/metalerts/2.0/example.json');
		return this.last;
	}

	lastRun(): Outcome {
		expect(this.last, 'the node or the trigger has not run').toBeDefined();
		return this.last as Outcome;
	}

	private triggerOf(): TriggerSession {
		expect(this.trigger, 'the scenario has a trigger').toBeDefined();
		return this.trigger as TriggerSession;
	}

	private expectTriggerAddress(address: string): void {
		for (const options of this.lastRun().requests) {
			expectRequest(options, address, [`lang=${String(this.triggerLanguage)}`]);
		}
	}
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? `${failure.constructor.name}: ${failure.message}` : String(failure);
}

/** The run sent exactly `count` requests. */
export function expectRequestCount(run: Outcome, count: number): void {
	expect(run.requests.length, 'requests sent').toBe(count);
}

/** Exactly one request, with exactly one If-Modified-Since of the value given, or none when undefined. */
export function expectIfModifiedSince(run: Outcome, value: string | undefined): void {
	expectRequestCount(run, 1);
	const values = headerValues(run.requests[0] as Record<string, unknown>, 'If-Modified-Since');
	expect(values, 'If-Modified-Since headers of the request').toStrictEqual(value === undefined ? [] : [value]);
}

/** The run threw nothing. */
export function expectRaisedNothing(run: Outcome): void {
	expect(run.settled, 'the run ended').toBe(true);
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
}

/** The run threw a NodeOperationError whose message is the text. */
export function expectInputError(run: Outcome, message: string): void {
	expect(run.settled, 'the run ended').toBe(true);
	expect(run.failure, 'the run raised an error').toBeDefined();
	expect(run.failure, `the error ${describeFailure(run.failure)}`).toBeInstanceOf(NodeOperationError);
	expect((run.failure as Error).message, 'the message of the error').toBe(message);
}

/** The json of every item of every output. The run must have thrown nothing. */
export function outputItems(run: Outcome): Array<Record<string, unknown>> {
	expectRaisedNothing(run);
	expect(Array.isArray(run.output), 'the run resolved to a list of outputs').toBe(true);
	const items: Array<Record<string, unknown>> = [];
	for (const branch of run.output as unknown[]) {
		expect(Array.isArray(branch), 'each output is a list of items').toBe(true);
		for (const item of branch as unknown[]) {
			const json = (item as { json?: unknown } | null)?.json;
			expect(isObject(json), `output item ${items.length + 1} has json`).toBe(true);
			items.push(json as Record<string, unknown>);
		}
	}
	return items;
}

/** The node gave `count` items: execute threw nothing and its outputs hold that many items. */
export function expectItems(run: Outcome, count: number): Array<Record<string, unknown>> {
	const items = outputItems(run);
	expect(items.length, 'the number of output items').toBe(count);
	return items;
}

function sourceOf(item: Record<string, unknown>, index: number): Record<string, unknown> {
	expect(isObject(item.source), `output item ${index + 1} has a source object`).toBe(true);
	return item.source as Record<string, unknown>;
}

/** `count` items, each with source.fromStore true and, when given, source.lastModified the value. */
export function expectStoredItems(run: Outcome, count: number, lastModified?: string): void {
	const items = expectItems(run, count);
	items.forEach((item, index) => {
		const source = sourceOf(item, index);
		expect(source.fromStore, `source.fromStore of output item ${index + 1}`).toBe(true);
		if (lastModified !== undefined) {
			expect(source.lastModified, `source.lastModified of output item ${index + 1}`).toBe(lastModified);
		}
	});
}

/**
 * The trigger emitted nothing or returned no item: poll resolved to null, or to a list of outputs
 * that holds no item, or threw and so resolved to nothing.
 */
export function expectNoItem(run: Outcome): void {
	if (run.failure !== undefined) {
		expect(run.output, 'what the run resolved to').toBeUndefined();
		return;
	}
	if (run.output === null) {
		return;
	}
	expect(outputItems(run).length, 'items given by the run').toBe(0);
}

/** The trigger emitted exactly the `count` items of `later` whose ids are not in `earlier`. */
export function expectNewItems(run: Outcome, count: number, later: string, earlier: string): void {
	const expected = newIds(later, earlier);
	expect(expected.length, `ids of ${later} not in ${earlier}`).toBe(count);
	const items = outputItems(run);
	expect(items.length, 'items emitted').toBe(count);
	expect(items.map((item) => String(item.id)).sort(), 'the ids of the emitted items').toStrictEqual(expected);
}

/** The run returned exactly one item, with the id, sample true and, when asked, source.fromStore true. */
export function expectSampleItem(run: Outcome, id: string, fromStore: boolean): void {
	const items = outputItems(run);
	expect(items.length, 'items returned').toBe(1);
	const json = items[0] as Record<string, unknown>;
	expect(json.id, 'the id of the item').toBe(id);
	expect(json.sample, 'the sample field of the item').toBe(true);
	if (fromStore) {
		expect(sourceOf(json, 0).fromStore, 'source.fromStore of the item').toBe(true);
	}
}
