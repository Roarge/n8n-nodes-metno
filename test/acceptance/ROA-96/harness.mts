// Test support for the ROA-96 acceptance tests. It is not a test file and defines no steps. See
// README.md in this directory. A trigger session runs the MET Norway Weather Alert Trigger through
// its poll method, in trigger mode for a poll and in manual mode for a manual run, with a fake poll
// context whose static data lasts for the whole session. The clock is vitest's fake Date. Nothing
// here reaches the network.

import { NodeOperationError, type INode } from 'n8n-workflow';
import { expect, vi } from 'vitest';
import { storedEntries } from '../../../nodes/MetNorwayWeather/store.ts';
import { loadWeatherCredential, type NodeProperty } from '../ROA-11/package-loader.mts';
import { loadAlertTrigger, triggerDisplayName } from '../ROA-33/trigger-loader.mts';
import {
	contact,
	emptyAnswer,
	headerValues,
	isObject,
	Parameters,
	parseSettings,
	recordedAnswer,
	response,
	type Answer,
} from '../ROA-34/harness.mts';
import { expectEmitsNothing, expectNoFailure, type Mode, type Run } from '../ROA-93/harness.mts';

export { expectIfModifiedSince, expectRequestCount, expectSample } from '../ROA-93/harness.mts';

export const exampleEnFile = 'test/fixtures/metalerts/ma-example-en.json';
export const county99File = 'test/fixtures/metalerts/ma-current-county99.json';
export const firstExampleId = '2.49.0.1.578.0.20240319110603.082';
export const apiBase = 'https://api.met.no/weatherapi';
export const examplePath = '/metalerts/2.0/example.json?lang=en';

const minuteMs = 60_000;

// Answers

/** An answer as served for one request, built from the options of the request at its time. */
export type Serve = (options: Record<string, unknown>) => Answer;

/** The recorded answer of a file: status and headers of its .meta.json, the body gzip-compressed. */
export function recorded(file: string): Serve {
	const answer = recordedAnswer(file);
	return () => answer;
}

/** The 304 of the issue's table: a Date equal to the clock, an Expires one minute later, no body. */
export function notModified(): Answer {
	const now = Date.now();
	return emptyAnswer(304, {
		date: new Date(now).toUTCString(),
		expires: new Date(now + minuteMs).toUTCString(),
		'content-length': '0',
	});
}

/** A 304 to a request with If-Modified-Since, and the recorded answer of the file to any other. */
export function notModifiedOr(file: string): Serve {
	const other = recordedAnswer(file);
	return (options) => (headerValues(options, 'If-Modified-Since').length > 0 ? notModified() : other);
}

// The trigger session

export class TriggerSession {
	settings: Array<[string, string | boolean]>;
	staticData: Record<string, unknown> = {};
	serve?: Serve;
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

	/** Sets one parameter by display name for the runs after it. The static data stays as it is. */
	change(displayName: string, value: string): void {
		const index = this.settings.findIndex(([name]) => name === displayName);
		if (index < 0) {
			this.settings.push([displayName, value]);
		} else {
			this.settings[index] = [displayName, value];
		}
	}

	/** The answer to every later request, until another is given. */
	answerWith(serve: Serve): void {
		this.serve = serve;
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

	/**
	 * n8n polls the trigger with County 01 to 20, every 10 minutes from the instant given, and MET
	 * answers each with the recorded file. Each poll sends exactly one request, raises nothing and
	 * emits nothing.
	 */
	async pollEveryCounty(from: string, file: string): Promise<void> {
		const start = Date.parse(from);
		expect(Number.isNaN(start), `${from} is a time`).toBe(false);
		for (let county = 1; county <= 20; county++) {
			const code = String(county).padStart(2, '0');
			const instant = new Date(start + (county - 1) * 10 * minuteMs).toISOString();
			this.change('County', code);
			this.setClock(instant);
			this.answerWith(recorded(file));
			const run = await this.poll();
			expect(run.sent.length, `requests sent by the poll with County ${code} at ${instant}`).toBe(1);
			expectNoFailure(run);
			expectEmitsNothing(run);
		}
	}

	lastRun(): Run {
		expect(this.last, 'the trigger has not run').toBeDefined();
		return this.last as Run;
	}

	/** The entries of the store in every object of the trigger's static data. */
	entries(): Array<Record<string, unknown>> {
		const found: Array<Record<string, unknown>> = [];
		for (const data of Object.values(this.staticData)) {
			found.push(...(storedEntries(data) as unknown as Array<Record<string, unknown>>));
		}
		return found;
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
			id: 'roa96-trigger',
			name: triggerDisplayName,
			type: `n8n-nodes-metno.${String(trigger.instance.description.name)}`,
			typeVersion: Array.isArray(version) ? Math.max(...(version as number[])) : Number(version ?? 1),
			position: [0, 0],
			parameters: parameters.all() as INode['parameters'],
		};

		const result: Run = { mode, sent: [] };
		const serve = this.serve;
		const send = async (options: unknown) => {
			const given = isObject(options) ? options : {};
			result.sent.push(given);
			if (serve === undefined) {
				throw new Error('The scenario gives MET no answer for this request');
			}
			return response(serve(given));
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

// Checks of the store

function holdsBody(entry: Record<string, unknown>): boolean {
	return entry.body !== undefined && entry.body !== null;
}

/** The number of entries of the store whose body is kept. */
export function expectBodiesStored(session: TriggerSession, count: number): void {
	expect(session.entries().filter(holdsBody).length, 'bodies stored').toBe(count);
}

/** Whether the store keeps the body of the normalised URL of the API base and the path and query. */
export function expectBodyKept(session: TriggerSession, pathAndQuery: string, kept: boolean): void {
	const url = `${apiBase}${pathAndQuery}`;
	const found = session.entries().filter((entry) => entry.url === url && holdsBody(entry));
	expect(found.length > 0, `the store keeps the body of ${url}`).toBe(kept);
}
