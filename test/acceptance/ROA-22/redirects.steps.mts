// Step definitions for test/acceptance/ROA-22/redirects.feature (R-REQ-06, R-ER-08, R-ER-09,
// R-ER-10). See README.md in this directory for what the tests rely on.
//
// The node is set up and run as in test/acceptance/ROA-11: the steps keep their state in
// state.roa11. Steps defined elsewhere and used here: the two Background steps and "the node
// runs" (ROA-11, with the runner of ROA-21 and ROA-67, which answers the requests in the order
// they are sent), "exactly one request is sent" (ROA-7 and ROA-8), "the item fails with an input
// error" (ROA-18), and "the item fails with an API error", "the failure cause is
// temporarily-unavailable" and the messages of R-ER-06 and R-ER-09 (ROA-21).
//
// Two texts also match steps of ROA-21, which require an API error, and are defined here with
// priority 1: "the failure cause is configuration-invalid" and "the message is" with the text of
// R-ER-08. In these scenarios they read the error without checking its class, which the step
// "the item fails with an input error" checks. Outside these scenarios the first behaves exactly
// as the ROA-21 definition does. No scenario elsewhere uses the R-ER-08 message. Nothing here
// reaches the network.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { NodeApiError } from 'n8n-workflow';
import { Given, Then } from 'quickpickle';
import { expect } from 'vitest';
import { repoFile } from '../ROA-11/package-loader.mts';

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

interface SentRequest {
	helper: string;
	options: Record<string, unknown>;
}

// The part of the ROA-11 state these steps use. See test/acceptance/ROA-11/forecast.steps.mts.
interface Roa11 {
	common: Record<string, string | number>;
	items: Array<Record<string, string | number>>;
	answers: Map<number, Answer>;
	defaultAnswer?: Answer;
	sent: SentRequest[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface Roa22 {
	// The Location of the first answer, in criteria 1 to 3.
	firstLocation?: string;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa22?: Roa22;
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

function roa22Of(state: State): Roa22 {
	roa11Of(state);
	state.roa22 ??= {};
	return state.roa22;
}

// Answers

const bergenFile = 'test/fixtures/locationforecast/lf-compact-bergen.json';
const compactPath = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const followedLocation = `${compactPath}?altitude=12&lat=60.3913&lon=5.3221`;

interface FixtureMeta {
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.[a-z]+$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

// A recorded answer: the bytes of the file with the status and headers of its .meta.json,
// gzip-compressed when the recorded content-encoding is gzip. The status may be replaced.
function recordedAnswer(file: string, statusCode?: number): Answer {
	const meta = metaOf(file);
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: statusCode ?? meta.response.status, headers, body };
}

// A described redirect: status 302, an empty body and a Location header.
function redirectAnswer(location: string): Answer {
	return { statusCode: 302, headers: { location, 'content-length': '0' }, body: Buffer.alloc(0) };
}

// A described answer with a plain, uncompressed body.
function plainAnswer(statusCode: number, contentType: string, body: Buffer): Answer {
	return {
		statusCode,
		headers: { 'content-type': contentType, 'content-length': String(body.length) },
		body,
	};
}

function stepLocation(k: number): string {
	return `${compactPath}?lat=60.3913&lon=5.3221&altitude=12&step=${k}`;
}

function parsedBergen(): unknown {
	return JSON.parse(readFileSync(repoFile(bergenFile), 'utf8')) as unknown;
}

// Reading the requests and the outcome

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

function methodOf(request: SentRequest): unknown {
	return request.options.method === undefined ? 'GET' : request.options.method;
}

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

function onlyItem(roa11: Roa11): Item {
	const items = outputItems(roa11);
	expect(items.length, 'number of output items').toBe(1);
	return items[0] as Item;
}

interface ThrownError {
	message?: unknown;
	description?: unknown;
	failure?: { cause?: unknown };
}

function thrown(roa11: Roa11): ThrownError {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	return roa11.failure as ThrownError;
}

// Given

Given(
	/^MET answers the first request with (test\/fixtures\/locationforecast\/lf-unknown-endpoint\.body)$/,
	(state: State, file: string) => {
		const answer = recordedAnswer(file);
		roa22Of(state).firstLocation = answer.headers.location;
		roa11Of(state).answers.set(0, answer);
	},
);

Given(
	/^that response has status (\d{3}), an empty body and Location "([^"]+)"$/,
	(state: State, status: string, location: string) => {
		const answer = roa11Of(state).answers.get(0);
		expect(answer, 'the first answer').toBeDefined();
		expect((answer as Answer).statusCode, 'status of the recorded answer').toBe(Number(status));
		expect((answer as Answer).body.length, 'length of the recorded body').toBe(0);
		expect((answer as Answer).headers.location, 'Location of the recorded answer').toBe(location);
	},
);

Given(/^MET answers the first request with a 302 whose Location is "([^"]+)"$/, (state: State, location: string) => {
	roa22Of(state).firstLocation = location;
	roa11Of(state).answers.set(0, redirectAnswer(location));
});

Given('MET answers the first request with the 302 described above', (state: State) => {
	roa22Of(state).firstLocation = followedLocation;
	roa11Of(state).answers.set(0, redirectAnswer(followedLocation));
});

Given(
	/^MET answers a GET to the Location address with (test\/fixtures\/[^ ]+\.json)$/,
	(state: State, file: string) => {
		expect(roa22Of(state).firstLocation, 'the first answer gives a Location').toBe(followedLocation);
		roa11Of(state).answers.set(1, recordedAnswer(file));
	},
);

Given('MET answers every request with a 302 as described above', (state: State) => {
	roa22Of(state);
	const roa11 = roa11Of(state);
	// The answer to request k (counted from 1) has step=k. A request beyond the tenth would get
	// the answer of the tenth again.
	for (let k = 1; k <= 10; k++) {
		roa11.answers.set(k - 1, redirectAnswer(stepLocation(k)));
	}
	roa11.defaultAnswer = redirectAnswer(stepLocation(10));
});

Given('MET answers the first request with the HTML response described above', (state: State) => {
	roa22Of(state);
	const body = Buffer.from(
		'<!DOCTYPE html><html><head><title>Locationforecast</title></head><body></body></html>',
		'utf8',
	);
	roa11Of(state).answers.set(0, plainAnswer(200, 'text/html; charset=utf-8', body));
});

Given('MET answers the first request with the 503 HTML response described above', (state: State) => {
	roa22Of(state);
	const body = Buffer.from(
		'<!DOCTYPE html><html><head><title>503 Service Unavailable</title></head><body></body></html>',
		'utf8',
	);
	roa11Of(state).answers.set(0, plainAnswer(503, 'text/html; charset=utf-8', body));
});

Given(
	/^MET answers the first request with status (200|203) and the truncated body described above$/,
	(state: State, status: string) => {
		roa22Of(state);
		const cut = readFileSync(repoFile(bergenFile)).subarray(0, 4096);
		expect(() => JSON.parse(cut.toString('utf8')), 'the first 4096 bytes do not parse').toThrow();
		roa11Of(state).answers.set(0, plainAnswer(Number(status), 'application/json', Buffer.from(cut)));
	},
);

Given('MET answers the first request with the 203 response described above', (state: State) => {
	roa22Of(state);
	roa11Of(state).answers.set(0, recordedAnswer(bergenFile, 203));
});

// Then: requests

Then('exactly two requests are sent, both with the GET method', (state: State) => {
	const sent = roa11Of(state).sent;
	expect(sent.length, 'number of requests sent').toBe(2);
	sent.forEach((request, index) => expect(methodOf(request), `method of request ${index + 1}`).toBe('GET'));
});

Then(/^the second goes to (https:\/\/\S+)$/, (state: State, url: string) => {
	const sent = roa11Of(state).sent;
	expect(sent.length, 'number of requests sent').toBeGreaterThanOrEqual(2);
	expect(requestUrl((sent[1] as SentRequest).options), 'URL of the second request').toBe(url);
});

Then('exactly four requests are sent, the first request and three followed redirects', (state: State) => {
	const sent = roa11Of(state).sent;
	expect(sent.length, 'number of requests sent').toBe(4);
	for (let k = 1; k <= 3; k++) {
		const request = sent[k] as SentRequest;
		expect(methodOf(request), `method of request ${k + 1}`).toBe('GET');
		expect(requestUrl(request.options), `URL of request ${k + 1}`).toBe(stepLocation(k));
	}
});

Then('no fifth request is sent', (state: State) => {
	expect(roa11Of(state).sent.length, 'number of requests sent').toBeLessThan(5);
});

// Then: the error

// Also defined by test/acceptance/ROA-21, see the note at the top of this file.
Then(
	'the failure cause is configuration-invalid',
	(state: State) => {
		const error = thrown(roa11Of(state));
		if (state.roa22 === undefined) {
			expect(error, 'the error is an API error (NodeApiError)').toBeInstanceOf(NodeApiError);
		}
		expect(error.failure?.cause, 'failure cause').toBe('configuration-invalid');
	},
	1,
);

// Also matched by the ROA-21 definition, see the note at the top of this file.
Then(
	/^the message is "(MET Norway does not recognise the request path)"$/,
	(state: State, message: string) => {
		expect(thrown(roa11Of(state)).message, 'message').toBe(message);
	},
	1,
);

// The wording of the advice is checked by review. The test checks that there is a description.
Then('the description advises updating the package', (state: State) => {
	const description = thrown(roa11Of(state)).description;
	expect(typeof description, 'the error has a description').toBe('string');
	expect((description as string).trim(), 'description').not.toBe('');
});

// Then: the output

Then(
	'the node outputs one item whose data deep-equals the parsed JSON of lf-compact-bergen.json',
	(state: State) => {
		expect(onlyItem(roa11Of(state)).json.data, 'data').toStrictEqual(parsedBergen());
	},
);

Then('the node outputs one item and does not fail', (state: State) => {
	onlyItem(roa11Of(state));
});

Then('its data deep-equals the parsed JSON of lf-compact-bergen.json', (state: State) => {
	expect(onlyItem(roa11Of(state)).json.data, 'data').toStrictEqual(parsedBergen());
});

Then(/^its source\.warning is "([^"]*)"$/, (state: State, warning: string) => {
	const source = onlyItem(roa11Of(state)).json.source;
	expect(source !== null && typeof source === 'object' && !Array.isArray(source), 'source is an object').toBe(
		true,
	);
	expect((source as Record<string, unknown>).warning, 'source.warning').toBe(warning);
});
