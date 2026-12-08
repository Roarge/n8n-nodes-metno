// Test support for the ROA-83 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A trigger session runs the MET Norway Weather Alert Trigger through
// its poll method with a fake poll context, in trigger mode for a poll and in manual mode for a
// manual run. Its static data lasts for the whole session. The clock is vitest's fake Date. Nothing
// here reaches the network.

import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	fixtureIds,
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

export const statusWarning = 'MET Norway marks this product version as deprecated or in beta.';

export interface Run {
	kind: 'poll' | 'manual';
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

/** The recorded answer of a file, its body and its other headers, with another status. */
export function recordedWithStatus(file: string, status: number): Answer {
	return { ...recordedAnswer(file), statusCode: status };
}

// The trigger session

export class TriggerSession {
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown> = {};
	answer?: Answer;
	// True when MET has been given an answer that the next run has not yet used.
	answerMustBeUsed = false;
	last?: Run;
	private fakeClock = false;

	/** Settings as "Language "no" and Include Alerts Active at Start on". */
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

	answerWith(answer: Answer): void {
		this.answer = answer;
		this.answerMustBeUsed = true;
	}

	/** A poll the scenario gives as having happened: one request, and no error. */
	async earlierPoll(instant: string, file: string): Promise<void> {
		this.setClock(instant);
		this.answer = recorded(file);
		const run = await this.run('trigger');
		expect(run.sent.length, `requests sent by the poll at ${instant}`).toBe(1);
		if (run.failure !== undefined) {
			expect.fail(`the poll at ${instant} stopped with an error: ${describeFailure(run.failure)}`);
		}
		this.answer = undefined;
	}

	/** n8n polls the trigger. */
	async poll(): Promise<Run> {
		return this.runNow('trigger');
	}

	/** The trigger runs in manual mode. */
	async manual(): Promise<Run> {
		return this.runNow('manual');
	}

	lastRun(): Run {
		expect(this.last, 'the trigger has not run').toBeDefined();
		return this.last as Run;
	}

	// The first run after MET is given an answer must send one request.
	private async runNow(mode: 'trigger' | 'manual'): Promise<Run> {
		this.last = await this.run(mode);
		const mustSend = this.answerMustBeUsed;
		this.answerMustBeUsed = false;
		if (mustSend) {
			expect(this.last.sent.length, 'requests sent by the run that MET answers').toBe(1);
		}
		return this.last;
	}

	private async run(mode: 'trigger' | 'manual'): Promise<Run> {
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
			id: 'roa83-trigger',
			name: triggerDisplayName,
			type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
		};

		const result: Run = { kind: mode === 'manual' ? 'manual' : 'poll', sent: [] };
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
		this.staticData = JSON.parse(JSON.stringify(staticData)) as Record<string, unknown>;
		return result;
	}
}

// Checks

function describeFailure(failure: unknown): string {
	return failure instanceof Error ? failure.message : String(failure);
}

export function expectRequestCount(run: Run, count: number): void {
	expect(run.sent.length, 'requests sent').toBe(count);
}

/** Every item of every output the run resolved to. */
export function itemsOf(run: Run): Item[] {
	if (run.failure !== undefined) {
		expect.fail(`the run stopped with an error: ${describeFailure(run.failure)}`);
	}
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

function sortedIds(found: Item[]): string[] {
	return found.map((item) => String(item.json.id)).sort();
}

/** A poll emits exactly the count items whose ids, as a set, are those of the file. */
export function expectItemsIn(run: Run, count: number, file: string): Item[] {
	expect(run.kind, 'the run is a poll').toBe('poll');
	const expected = [...new Set(fixtureIds(file))].sort();
	expect(expected.length, `ids in ${file}`).toBe(count);
	const found = itemsOf(run);
	expect(found.length, 'items emitted').toBe(count);
	expect(sortedIds(found), 'the ids of the emitted items').toStrictEqual(expected);
	return found;
}

/** A poll emits exactly the count items of the later file whose ids are not in the earlier file. */
export function expectItemsNotIn(run: Run, count: number, later: string, earlier: string): Item[] {
	expect(run.kind, 'the run is a poll').toBe('poll');
	const expected = newIds(later, earlier);
	expect(expected.length, `ids of ${later} not in ${earlier}`).toBe(count);
	const found = itemsOf(run);
	expect(found.length, 'items emitted').toBe(count);
	expect(sortedIds(found), 'the ids of the emitted items').toStrictEqual(expected);
	return found;
}

/** A manual run returns one item, with the id given and sample the boolean true. */
export function expectSample(run: Run, id: string): Item {
	expect(run.kind, 'the run is a manual run').toBe('manual');
	const found = itemsOf(run);
	expect(found.length, 'items returned').toBe(1);
	const item = found[0] as Item;
	expect(item.json.id, 'id').toBe(id);
	expect(item.json.sample, 'sample').toBe(true);
	return item;
}

export interface ExpectedSource {
	// The time T of the answer, as an ISO 8601 UTC string.
	at: string;
	expires: string;
	lastModified: string;
	warning: boolean;
}

const isoUtcPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/;

/** The item holds `source` with exactly the keys and values of the source of the answer at T. */
export function expectSource(item: Item, expected: ExpectedSource, label = 'the item'): void {
	const source = item.json.source;
	expect(isObject(source), `${label} holds a source object`).toBe(true);
	const actual = source as Record<string, unknown>;
	const keys = [
		'fetchedAt',
		'revalidatedAt',
		'expires',
		'lastModified',
		'fromStore',
		'product',
		'attribution',
		'licenceUrl',
		...(expected.warning ? ['warning'] : []),
	];
	expect(Object.keys(actual).sort(), `the keys of the source of ${label}`).toStrictEqual(keys.sort());
	const fetchedAt = actual.fetchedAt;
	expect(typeof fetchedAt, `source.fetchedAt of ${label} is a string`).toBe('string');
	expect(isoUtcPattern.test(fetchedAt as string), `source.fetchedAt of ${label} is ISO 8601 UTC`).toBe(true);
	expect(Date.parse(fetchedAt as string), `the time source.fetchedAt of ${label} denotes`).toBe(
		Date.parse(expected.at),
	);
	expect(actual.revalidatedAt, `source.revalidatedAt of ${label}`).toBeNull();
	expect(actual.expires, `source.expires of ${label}`).toBe(expected.expires);
	expect(actual.lastModified, `source.lastModified of ${label}`).toBe(expected.lastModified);
	expect(actual.fromStore, `source.fromStore of ${label}`).toBe(false);
	expect(actual.product, `source.product of ${label}`).toBe('metalerts/2.0');
	expect(actual.attribution, `source.attribution of ${label}`).toBe('Data from MET Norway');
	expect(actual.licenceUrl, `source.licenceUrl of ${label}`).toBe('https://api.met.no/license_data.html');
	if (expected.warning) {
		expect(actual.warning, `source.warning of ${label}`).toBe(statusWarning);
	}
}

/** Every item emitted carries the source of the answer at T. */
export function expectSources(found: Item[], expected: ExpectedSource): void {
	expect(found.length, 'items to check').toBeGreaterThan(0);
	found.forEach((item, index) => {
		expectSource(item, expected, `item ${index + 1} (${String(item.json.id)})`);
	});
}
