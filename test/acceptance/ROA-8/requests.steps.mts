// Step definitions for test/acceptance/ROA-8/requests.feature (R-REQ-01, R-REQ-02, R-REQ-04,
// R-REQ-05). See README.md in this directory for what the tests rely on.
//
// The code under test is createMetRequester in nodes/MetNorwayWeather/transport.ts. It is given
// a fake send function in place of n8n's HTTP helper. The fake records every call and answers
// as the scenario says, with the body as the bytes MET sent, still gzip-compressed when the
// answer carries content-encoding gzip. Nothing reaches the network.
//
// Scenarios run on vitest's fake clock, starting at 0 ms. setTimeout and Date are faked, so
// sleep from n8n-workflow and Date.now() follow it. setImmediate stays real, so the steps can
// let real work (such as decompression) finish between steps of the fake clock.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { After, Given, Then, When } from 'quickpickle';
import { expect, vi } from 'vitest';

const contact = 'https://vaerlogg.no/kontakt';
const base = 'https://api.met.no/weatherapi';

// The path of the recorded Bergen forecast, used where a scenario names no path.
const bergenPath = '/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12';
const osloTidePath = '/tidalwater/1.1/?harbor=oslo';

// Three different paths for the scenarios on spacing. Only their being different matters.
const distinctPaths = [
	'/locationforecast/2.0/compact?lat=60.3913&lon=5.3221',
	'/locationforecast/2.0/compact?lat=59.9139&lon=10.7522',
	'/locationforecast/2.0/compact?lat=63.4305&lon=10.3951',
];

// How long the fake clock may run while waiting for the requests of a scenario to settle.
const clockLimitMs = 10_000;

interface Answer {
	delayMs: number;
	status?: number;
	headers?: Record<string, string>;
	body?: Buffer;
	fault?: 'ECONNRESET' | 'ECONNREFUSED';
}

interface SendOptions {
	url?: unknown;
	baseURL?: unknown;
	method?: unknown;
	headers?: Record<string, unknown>;
	qs?: Record<string, unknown>;
}

interface SentRequest {
	options: SendOptions;
	start: number;
}

interface Outcome {
	settled: boolean;
	value?: unknown;
	error?: unknown;
}

interface Roa8 {
	paths: string[];
	answers: Map<number, Answer>;
	defaultAnswer: Answer;
	sent: SentRequest[];
	waiting: number;
	mostWaiting: number;
	outcomes: Outcome[];
	readBody?: boolean;
}

interface Roa8State {
	roa8?: Roa8;
	config: { stepTimeout: number };
}

// QuickPickle stops a step after state.config.stepTimeout, timed with the global setTimeout.
// Once the fake clock is installed that timer runs on the fake clock, so moving the clock on by
// 5 minutes would fire it. QuickPickle builds a new config for every scenario, so the limit is
// raised for the scenario that installs the fake clock only. A step that hangs in real time is
// still stopped by the test timeout of vitest.
const fakeClockStepTimeoutMs = 3_600_000;

type Requester = (path: string) => Promise<{ body?: unknown }>;
type CreateMetRequester = (
	send: (options: SendOptions) => Promise<unknown>,
	contact: string,
) => Requester;

function repoFile(relative: string): string {
	return fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
}

function fixtureBytes(relative: string): Buffer {
	return readFileSync(repoFile(relative));
}

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function fixtureMeta(relative: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(relative), 'utf8')) as FixtureMeta;
}

function emptyAnswer(status: number): Answer {
	return { delayMs: 0, status, headers: { 'content-length': '0' }, body: Buffer.alloc(0) };
}

function jsonAnswer(body: Buffer, delayMs: number): Answer {
	return {
		delayMs,
		status: 200,
		headers: { 'content-type': 'application/json', 'content-length': String(body.length) },
		body,
	};
}

function stateOf(state: Roa8State): Roa8 {
	if (state.roa8 === undefined) {
		state.roa8 = {
			paths: [],
			answers: new Map(),
			defaultAnswer: jsonAnswer(Buffer.from('{}'), 0),
			sent: [],
			waiting: 0,
			mostWaiting: 0,
			outcomes: [],
		};
	}
	return state.roa8;
}

function headerValues(options: SendOptions, name: string): unknown[] {
	const headers = options.headers ?? {};
	return Object.keys(headers)
		.filter((key) => key.toLowerCase() === name.toLowerCase())
		.map((key) => headers[key]);
}

// The URL a call to send asks for. The full URL must be in url, with no baseURL and no qs.
function urlOf(options: SendOptions): unknown {
	expect(options.baseURL, 'the request options carry a baseURL').toBeUndefined();
	expect(Object.keys(options.qs ?? {}), 'the request options carry query parameters in qs').toEqual([]);
	return options.url;
}

function methodOf(options: SendOptions): unknown {
	return options.method === undefined ? 'GET' : options.method;
}

function fakeSend(roa8: Roa8): (options: SendOptions) => Promise<unknown> {
	return (options: SendOptions) => {
		const index = roa8.sent.length;
		roa8.sent.push({ options, start: Date.now() });
		roa8.waiting += 1;
		roa8.mostWaiting = Math.max(roa8.mostWaiting, roa8.waiting);
		const answer = roa8.answers.get(index) ?? roa8.defaultAnswer;

		return new Promise((resolve, reject) => {
			const settle = () => {
				roa8.waiting -= 1;
				if (answer.fault !== undefined) {
					const text = answer.fault === 'ECONNRESET' ? 'read ECONNRESET' : 'connect ECONNREFUSED';
					reject(Object.assign(new Error(text), { code: answer.fault }));
					return;
				}
				resolve({
					statusCode: answer.status,
					statusMessage: '',
					headers: { ...answer.headers },
					body: Buffer.from(answer.body ?? Buffer.alloc(0)),
				});
			};
			if (answer.delayMs === 0) {
				settle();
			} else {
				setTimeout(settle, answer.delayMs);
			}
		});
	};
}

async function realYield(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}

function allSettled(roa8: Roa8): boolean {
	return roa8.outcomes.every((outcome) => outcome.settled);
}

// Starts the fake clock at 0 ms, asks for every path of the scenario at once and runs the
// clock until every request has settled or the clock limit is reached.
async function sendAll(state: Roa8State): Promise<void> {
	const roa8 = stateOf(state);
	expect(roa8.paths.length, 'the scenario gave no request').toBeGreaterThan(0);
	// The cast goes through unknown so that the module may use n8n's own option and response types.
	const { createMetRequester } = (await import('../../../nodes/MetNorwayWeather/transport.ts')) as unknown as {
		createMetRequester: CreateMetRequester;
	};
	vi.useFakeTimers({
		now: 0,
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
	});
	state.config.stepTimeout = fakeClockStepTimeoutMs;
	const request = createMetRequester(fakeSend(roa8), contact);
	for (const path of roa8.paths) {
		const outcome: Outcome = { settled: false };
		roa8.outcomes.push(outcome);
		request(path).then(
			(value) => {
				outcome.settled = true;
				outcome.value = value;
			},
			(error: unknown) => {
				outcome.settled = true;
				outcome.error = error;
			},
		);
	}
	while (!allSettled(roa8) && Date.now() < clockLimitMs) {
		await realYield();
		await vi.advanceTimersByTimeAsync(0);
		await realYield();
		if (allSettled(roa8)) break;
		await vi.advanceTimersByTimeAsync(1);
	}
}

function onlyRequest(roa8: Roa8): SentRequest {
	expect(roa8.sent.length, 'number of requests sent').toBe(1);
	return roa8.sent[0] as SentRequest;
}

function startOf(roa8: Roa8, index: number, label: string): number {
	expect(roa8.sent.length, `the ${label} request was never sent`).toBeGreaterThan(index);
	return (roa8.sent[index] as SentRequest).start;
}

function bodyRead(roa8: Roa8): unknown {
	expect(roa8.readBody, 'the body was not read').toBe(true);
	const outcome = roa8.outcomes[0];
	expect(outcome?.settled, 'the request did not settle').toBe(true);
	expect(outcome?.error, 'the request failed').toBeUndefined();
	const value = outcome?.value as { body?: unknown } | undefined;
	expect(value !== null && typeof value === 'object', 'the request gave no response object').toBe(true);
	return (value as { body?: unknown }).body;
}

function valueAt(value: unknown, dottedPath: string): unknown {
	let current = value;
	for (const key of dottedPath.split('.')) {
		expect(current !== null && typeof current === 'object', `no object at ${key} of ${dottedPath}`).toBe(true);
		current = (current as Record<string, unknown>)[key];
	}
	return current;
}

After(async () => {
	vi.useRealTimers();
});

// Requests and answers

Given(/^a request for "([^"]*)"$/, (state: Roa8State, path: string) => {
	stateOf(state).paths = [path];
});

Given(
	/^MET answers with the response recorded in (test\/fixtures\/[^ ]+)\.json and its \.meta\.json$/,
	(state: Roa8State, fixture: string) => {
		const meta = fixtureMeta(`${fixture}.meta.json`);
		const plain = fixtureBytes(`${fixture}.json`);
		const headers = { ...meta.response.headers };
		const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
		headers['content-length'] = String(body.length);
		stateOf(state).defaultAnswer = { delayMs: 0, status: meta.response.status, headers, body };
	},
);

Given(
	/^MET answers with status 200, "Content-Type: application\/json" and the body "([^"]*)"$/,
	(state: Roa8State, body: string) => {
		stateOf(state).defaultAnswer = jsonAnswer(Buffer.from(body, 'utf8'), 0);
	},
);

Given(
	/^MET answers with status 200, "Content-Type: application\/json", "Content-Encoding: gzip" and a body that is the gzip compression of (test\/fixtures\/[^ ]+\.json)$/,
	(state: Roa8State, fixture: string) => {
		const body = gzipSync(fixtureBytes(fixture));
		const roa8 = stateOf(state);
		roa8.paths = [bergenPath];
		roa8.defaultAnswer = {
			delayMs: 0,
			status: 200,
			headers: {
				'content-type': 'application/json',
				'content-encoding': 'gzip',
				'content-length': String(body.length),
			},
			body,
		};
	},
);

Given(
	/^MET answers with status 200, the content-type recorded in (test\/fixtures\/[^ ]+\.meta\.json), no Content-Encoding and the body of (test\/fixtures\/[^ ]+)$/,
	(state: Roa8State, metaFile: string, bodyFile: string) => {
		const contentType = fixtureMeta(metaFile).response.headers['content-type'];
		expect(contentType, 'the recorded response has no content-type').toBeDefined();
		const body = fixtureBytes(bodyFile);
		const roa8 = stateOf(state);
		roa8.paths = [osloTidePath];
		roa8.defaultAnswer = {
			delayMs: 0,
			status: 200,
			headers: { 'content-type': contentType as string, 'content-length': String(body.length) },
			body,
		};
	},
);

Given(
	/^one execution asks for (two|three) different requests at 0 ms$/,
	(state: Roa8State, count: string) => {
		const roa8 = stateOf(state);
		roa8.paths = distinctPaths.slice(0, count === 'two' ? 2 : 3);
		roa8.defaultAnswer = jsonAnswer(Buffer.from('{}'), 10);
	},
);

Given('MET answers each request 10 ms after it starts', (state: Roa8State) => {
	stateOf(state).defaultAnswer = jsonAnswer(Buffer.from('{}'), 10);
});

Given('MET answers the first 700 ms after it starts', (state: Roa8State) => {
	stateOf(state).answers.set(0, jsonAnswer(Buffer.from('{}'), 700));
});

Given(
	'the connection for the first is reset 30 ms after it starts, before any answer',
	(state: Roa8State) => {
		stateOf(state).answers.set(0, { delayMs: 30, fault: 'ECONNRESET' });
	},
);

Given(/^the outcome of sending it is (.+)$/, (state: Roa8State, outcome: string) => {
	const roa8 = stateOf(state);
	const status = /^status (\d{3}) with an empty body$/.exec(outcome);
	if (status !== null) {
		roa8.defaultAnswer = emptyAnswer(Number(status[1]));
	} else if (outcome === 'status 200, a JSON content type and the first 100 bytes of the Bergen body') {
		const cut = fixtureBytes('test/fixtures/locationforecast/lf-compact-bergen.json').subarray(0, 100);
		roa8.defaultAnswer = jsonAnswer(Buffer.from(cut), 0);
	} else if (outcome === 'a connection reset before any answer') {
		roa8.defaultAnswer = { delayMs: 0, fault: 'ECONNRESET' };
	} else if (outcome === 'a connection refused') {
		roa8.defaultAnswer = { delayMs: 0, fault: 'ECONNREFUSED' };
	} else {
		throw new Error(`The steps do not know the outcome ${outcome}`);
	}
});

// Sending

When('the node sends the request', async (state: Roa8State) => {
	await sendAll(state);
});

When('the node sends the requests', async (state: Roa8State) => {
	await sendAll(state);
});

When('the node sends the request and reads the body', async (state: Roa8State) => {
	await sendAll(state);
	stateOf(state).readBody = true;
});

When('the clock then moves on by 5 minutes', async (state: Roa8State) => {
	expect(stateOf(state).outcomes.length, 'nothing was sent before the clock moves on').toBeGreaterThan(0);
	for (let step = 0; step < 300; step += 1) {
		await realYield();
		await vi.advanceTimersByTimeAsync(1000);
	}
	await realYield();
});

// The request as it goes out

Then('exactly one request is sent', (state: Roa8State) => {
	onlyRequest(stateOf(state));
});

Then('its method is GET', (state: Roa8State) => {
	expect(methodOf(onlyRequest(stateOf(state)).options)).toBe('GET');
});

Then(/^its URL is "([^"]*)"$/, (state: Roa8State, url: string) => {
	expect(urlOf(onlyRequest(stateOf(state)).options)).toBe(url);
});

Then(/^it carries "Accept-Encoding: ([^"]*)"$/, (state: Roa8State, value: string) => {
	expect(headerValues(onlyRequest(stateOf(state)).options, 'Accept-Encoding')).toEqual([value]);
});

Then('it carries the User-Agent built from the Contact', async (state: Roa8State) => {
	const { buildUserAgent } = await import('../../../credentials/userAgent.ts');
	const expected = buildUserAgent(contact);
	expect(headerValues(onlyRequest(stateOf(state)).options, 'User-Agent')).toEqual([expected]);
});

Then('no request with method HEAD is sent at any point', (state: Roa8State) => {
	const roa8 = stateOf(state);
	expect(roa8.sent.length, 'no request was sent').toBeGreaterThan(0);
	for (const sent of roa8.sent) {
		expect(String(methodOf(sent.options)).toUpperCase()).not.toBe('HEAD');
	}
});

Then('exactly one request is sent, by GET', (state: Roa8State) => {
	expect(methodOf(onlyRequest(stateOf(state)).options)).toBe('GET');
});

Then(
	/^its URL is "([^"]*)" followed by "([^"]*)" unchanged$/,
	(state: Roa8State, prefix: string, path: string) => {
		expect(urlOf(onlyRequest(stateOf(state)).options)).toBe(prefix + path);
	},
);

// Reading the body

Then(
	/^the body read is the JSON of (test\/fixtures\/[^ ]+\.json)$/,
	(state: Roa8State, fixture: string) => {
		const expected: unknown = JSON.parse(fixtureBytes(fixture).toString('utf8'));
		expect(bodyRead(stateOf(state))).toEqual(expected);
	},
);

Then(/^its "([^"]+)" is (\[[^\]]*\])$/, (state: Roa8State, dottedPath: string, list: string) => {
	expect(valueAt(bodyRead(stateOf(state)), dottedPath)).toEqual(JSON.parse(list));
});

Then(/^its "([^"]+)" is "([^"]*)"$/, (state: Roa8State, dottedPath: string, text: string) => {
	expect(valueAt(bodyRead(stateOf(state)), dottedPath)).toBe(text);
});

Then(/^its "([^"]+)" holds (\d+) entries$/, (state: Roa8State, dottedPath: string, count: string) => {
	const value = valueAt(bodyRead(stateOf(state)), dottedPath);
	expect(Array.isArray(value), `${dottedPath} is not a list`).toBe(true);
	expect((value as unknown[]).length).toBe(Number(count));
});

Then(
	/^the text read is identical to the fixture file, (\d+) bytes long$/,
	(state: Roa8State, length: string) => {
		const expected = fixtureBytes('test/fixtures/tidalwater/tw-harbor-oslo.txt');
		expect(expected.length, 'the fixture file has changed').toBe(Number(length));
		const body = bodyRead(stateOf(state));
		expect(typeof body, 'the body read is not a text').toBe('string');
		expect(Buffer.byteLength(body as string, 'utf8')).toBe(Number(length));
		expect(body).toBe(expected.toString('utf8'));
	},
);

Then(
	/^its first line is "([^"]*)" with the leading space kept$/,
	(state: Roa8State, line: string) => {
		const body = bodyRead(stateOf(state));
		expect(typeof body, 'the body read is not a text').toBe('string');
		expect((body as string).split('\n')[0]).toBe(line);
	},
);

// Timing

Then('the first request starts at 0 ms', (state: Roa8State) => {
	expect(startOf(stateOf(state), 0, 'first')).toBe(0);
});

Then('the second starts no earlier than 200 ms', (state: Roa8State) => {
	expect(startOf(stateOf(state), 1, 'second')).toBeGreaterThanOrEqual(200);
});

Then('the third starts no earlier than 200 ms after the second', (state: Roa8State) => {
	const roa8 = stateOf(state);
	const second = startOf(roa8, 1, 'second');
	expect(startOf(roa8, 2, 'third') - second).toBeGreaterThanOrEqual(200);
});

Then(/^the second request starts no earlier than (\d+) ms$/, (state: Roa8State, ms: string) => {
	expect(startOf(stateOf(state), 1, 'second')).toBeGreaterThanOrEqual(Number(ms));
});

Then('at no moment are two requests waiting for an answer', (state: Roa8State) => {
	const roa8 = stateOf(state);
	expect(roa8.sent.length, 'not every request was sent').toBe(roa8.paths.length);
	expect(roa8.mostWaiting).toBe(1);
});

// Sending once

Then('exactly one request has been sent for that URL', (state: Roa8State) => {
	const roa8 = stateOf(state);
	const url = base + (roa8.paths[0] as string);
	const forUrl = roa8.sent.filter((sent) => sent.options.url === url);
	expect(forUrl.length, `requests sent for ${url}`).toBe(1);
});
