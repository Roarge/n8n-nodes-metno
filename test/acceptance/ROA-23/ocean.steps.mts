// Step definitions for test/acceptance/ROA-23/ocean.feature (R-OC-01, R-OC-02, R-OC-03, and
// R-OUT-06 and R-ER-04 for Ocean Forecast). See README.md in this directory for what the tests
// rely on.
//
// The node is set up and run by the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, which keeps its state in state.roa11. The steps below
// fill that state before the run and read it afterwards. Steps defined elsewhere and used here:
// "it sends one GET request to ...", "the query holds exactly ...", "every item holds ..." (for
// numbers) and "the item fails with an input error" of ROA-18, "the node does not fail" of ROA-24,
// "the item fails with an API error" and "the message is ..." of ROA-21, and the two
// "each item's source.derived..." steps of ROA-19. Nothing here reaches the network.
//
// Three texts here also match steps of other issues and are defined with priority 1, each only
// for the texts of this feature: "MET answers with the recorded response test/fixtures/
// oceanforecast/....json (status n)" (ROA-18 would set Date and Offset from the recording),
// "every item holds snapped true|false" (ROA-18 reads no booleans) and "the message is" with the
// inland message (ROA-21 requires an API error).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';

function repoFile(path: string): string {
	return fileURLToPath(new URL(`../../../${path}`, import.meta.url));
}

interface Answer {
	statusCode: number;
	headers: Record<string, string>;
	body: Buffer;
}

// The part of the ROA-11 state these steps use. See test/acceptance/ROA-11/forecast.steps.mts.
interface Roa11 {
	common: Record<string, string | number>;
	items: Array<Record<string, string | number>>;
	answers: Map<number, Answer>;
	defaultAnswer?: Answer;
	sent: Array<{ helper: string; options: Record<string, unknown> }>;
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface Roa23 {
	// The rows of the table of "the first item holds time ... and these values".
	rows?: Array<[string, string, string]>;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa7?: { sent: unknown[]; attempted: boolean };
	roa23?: Roa23;
}

type Item = { json: Record<string, unknown> };

interface ThrownError {
	message?: unknown;
	description?: unknown;
	failure?: { cause?: unknown };
}

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		// Read by the shared steps "exactly one request is sent" (ROA-7, ROA-8) and
		// "no request is sent" (ROA-7).
		state.roa8 = { sent: roa11.sent };
		const roa7 = { sent: roa11.sent } as { sent: unknown[]; attempted: boolean };
		Object.defineProperty(roa7, 'attempted', { get: () => roa11.ran, enumerable: true });
		state.roa7 = roa7;
	}
	return state.roa11;
}

function roa23Of(state: State): Roa23 {
	state.roa23 ??= {};
	return state.roa23;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function at(value: unknown, dottedPath: string): unknown {
	let current = value;
	for (const key of dottedPath.split('.')) {
		current = isObject(current) ? current[key] : undefined;
	}
	return current;
}

// Answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.(json|txt)$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

// A recording with the status and headers of its .meta.json. The body is gzip-compressed when the
// recorded content-encoding is gzip, and plain otherwise.
function recordedAnswer(file: string, status: string): Answer {
	const meta = metaOf(file);
	expect(meta.response.status, `the status recorded for ${file}`).toBe(Number(status));
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

function parsedFixture(file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(repoFile(file), 'utf8')) as Record<string, unknown>;
}

function jsonAnswer(body: unknown): Answer {
	const text = Buffer.from(JSON.stringify(body), 'utf8');
	return {
		statusCode: 200,
		headers: { 'content-type': 'application/json', 'content-length': String(text.length) },
		body: text,
	};
}

// The body MET answered with in this scenario, as parsed JSON.
function answeredBody(roa11: Roa11): Record<string, unknown> {
	const answer = roa11.defaultAnswer;
	expect(answer, 'MET has been given no answer').toBeDefined();
	const { headers, body } = answer as Answer;
	const plain = headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body;
	return JSON.parse(plain.toString('utf8')) as Record<string, unknown>;
}

// Requests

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

function onlyRequest(roa11: Roa11): Record<string, unknown> {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.sent.length, 'number of requests sent').toBe(1);
	return (roa11.sent[0] as { options: Record<string, unknown> }).options;
}

// Output

function outputItems(state: State): Item[] {
	const roa11 = roa11Of(state);
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node stopped with an error').toBeUndefined();
	expect(Array.isArray(roa11.output), 'the node returned no list of outputs').toBe(true);
	const items: Item[] = [];
	for (const output of roa11.output as unknown[]) {
		expect(Array.isArray(output), 'an output of the node is not a list of items').toBe(true);
		for (const item of output as unknown[]) {
			const json = (item as { json?: unknown } | null)?.json;
			expect(isObject(json), 'an output item has no json object').toBe(true);
			items.push(item as Item);
		}
	}
	return items;
}

function firstItem(state: State): Record<string, unknown> {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	return (items[0] as Item).json;
}

function expectField(json: Record<string, unknown>, name: string, expected: unknown, what: string): void {
	expect(has(json, name), `${what} has no field ${name}`).toBe(true);
	expect(json[name], `${name} of ${what}`).toStrictEqual(expected);
}

function thrown(roa11: Roa11): ThrownError {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	return roa11.failure as ThrownError;
}

function descriptionOf(roa11: Roa11): string {
	const description = thrown(roa11).description;
	expect(typeof description, 'the error has a description').toBe('string');
	return description as string;
}

// Given: the node and its parameters

Given('the Ocean Forecast resource with operation Get', (state: State) => {
	roa11Of(state).common = { Resource: 'Ocean Forecast', Operation: 'Get' };
});

Given(new RegExp(`^Latitude ${number} and Longitude ${number}$`), (state: State, latitude: string, longitude: string) => {
	roa11Of(state).items = [{ Latitude: latitude, Longitude: longitude }];
});

Given(
	new RegExp(
		`^the Ocean Forecast resource with operation Get, Latitude ${number}, Longitude ${number} and Output (Simplified|Raw)$`,
	),
	(state: State, latitude: string, longitude: string, output: string) => {
		const roa11 = roa11Of(state);
		roa11.common = { Resource: 'Ocean Forecast', Operation: 'Get', Output: output };
		roa11.items = [{ Latitude: latitude, Longitude: longitude }];
	},
);

// Given: the answers

Given(
	/^MET answers with the recorded response (test\/fixtures\/oceanforecast\/[^ ]+\.json) \(status (\d{3})\)$/,
	(state: State, file: string, status: string) => {
		roa11Of(state).defaultAnswer = recordedAnswer(file, status);
	},
	1,
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/[^ ]+\.json) \(status (\d{3})\), whose geometry is (\[.*\])$/,
	(state: State, file: string, status: string, geometry: string) => {
		expect(at(parsedFixture(file), 'geometry.coordinates'), `the geometry of ${file}`).toStrictEqual(
			JSON.parse(geometry) as unknown,
		);
		roa11Of(state).defaultAnswer = recordedAnswer(file, status);
	},
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/[^ ]+\.json) \(status (\d{3})\), whose "properties\.meta\.error" is "([^"]*)" and whose "properties\.timeseries" is empty$/,
	(state: State, file: string, status: string, error: string) => {
		const body = parsedFixture(file);
		expect(at(body, 'properties.meta.error'), `properties.meta.error of ${file}`).toBe(error);
		expect(at(body, 'properties.timeseries'), `properties.timeseries of ${file}`).toStrictEqual([]);
		roa11Of(state).defaultAnswer = recordedAnswer(file, status);
	},
);

Given(
	/^MET answers with the recorded response (test\/fixtures\/[^ ]+\.txt) \(status (\d{3}), X-ErrorClass ([A-Za-z]+)\)$/,
	(state: State, file: string, status: string, errorClass: string) => {
		const answer = recordedAnswer(file, status);
		expect(answer.headers['x-errorclass'], `the X-ErrorClass recorded for ${file}`).toBe(errorClass);
		roa11Of(state).defaultAnswer = answer;
	},
);

Given(
	/^MET answers with status 200, content type application\/json and the body of (test\/fixtures\/[^ ]+\.json) with "geometry\.coordinates" set to (\[.*\])$/,
	(state: State, file: string, coordinates: string) => {
		const body = parsedFixture(file);
		expect(isObject(body.geometry), `the fixture ${file} has no geometry`).toBe(true);
		const changed = {
			...body,
			geometry: { ...(body.geometry as Record<string, unknown>), coordinates: JSON.parse(coordinates) as unknown },
		};
		roa11Of(state).defaultAnswer = jsonAnswer(changed);
	},
);

// Then: the request (criterion 4)

Then(/^the request query holds exactly (.+)$/, (state: State, list: string) => {
	const expected = list.split(/, | and /).map((pair) => pair.trim());
	const url = requestUrl(onlyRequest(roa11Of(state)));
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = query === '' ? [] : query.split('&');
	expect([...pairs].sort(), 'query parameters, in any order').toEqual([...expected].sort());
});

// Then: the items (criterion 2)

Then(
	/^it outputs (\d+) items, one per entry of "properties\.timeseries", in MET's order$/,
	(state: State, count: string) => {
		const items = outputItems(state);
		const steps = at(answeredBody(roa11Of(state)), 'properties.timeseries');
		expect(Array.isArray(steps), 'the answer has a timeseries list').toBe(true);
		expect((steps as unknown[]).length, 'entries of properties.timeseries').toBe(Number(count));
		expect(items.length, 'number of output items').toBe(Number(count));
		items.forEach((item, index) => {
			expect(item.json.time, `time of item ${index + 1}`).toBe((steps as Array<{ time: unknown }>)[index]?.time);
		});
	},
);

Then(
	/^the first item holds time "([^"]*)" and these values:$/,
	(state: State, time: string, table: DataTable) => {
		const json = firstItem(state);
		expectField(json, 'time', time, 'item 1');
		const [header, ...body] = table.raw().map((row) => row.map((cell) => String(cell).trim()));
		expect(header, 'table header').toEqual(['field', 'value', 'unit']);
		expect(body.length, 'table rows').toBeGreaterThan(0);
		const rows = body as Array<[string, string, string]>;
		for (const [field, value] of rows) {
			expectField(json, field, Number(value), 'item 1');
		}
		roa23Of(state).rows = rows;
	},
);

Then(`the unit of each field is found under that field's name in the item's "units"`, (state: State) => {
	const rows = roa23Of(state).rows;
	expect(rows, 'no fields were given before').toBeDefined();
	const units = firstItem(state).units;
	expect(isObject(units), 'units of item 1 is a plain object').toBe(true);
	for (const [field, , unit] of rows as Array<[string, string, string]>) {
		expectField(units as Record<string, unknown>, field, unit, 'units of item 1');
	}
});

Then(/^the first item has no field "([A-Za-z_]+)"$/, (state: State, name: string) => {
	expect(has(firstItem(state), name), `item 1 has a field ${name}`).toBe(false);
});

Then(
	new RegExp(`^the last item holds time "([^"]*)" and ([a-z_]+) ${number}$`),
	(state: State, time: string, name: string, value: string) => {
		const items = outputItems(state);
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		const json = (items[items.length - 1] as Item).json;
		expectField(json, 'time', time, 'the last item');
		expectField(json, name, Number(value), 'the last item');
	},
);

// Then: snapped (criteria 3, 4 and 7)

Then(
	/^every item holds snapped (true|false)$/,
	(state: State, snapped: string) => {
		const items = outputItems(state);
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		items.forEach((item, index) => expectField(item.json, 'snapped', snapped === 'true', `item ${index + 1}`));
	},
	1,
);

// Then: the inland answer (criteria 5 and 6)

Then(/^the failure cause is "([a-z-]+)"$/, (state: State, cause: string) => {
	expect(thrown(roa11Of(state)).failure?.cause, 'failure cause').toBe(cause);
});

Then(
	/^the message is "(There is no ocean forecast for this location)"$/,
	(state: State, message: string) => {
		expect(thrown(roa11Of(state)).message, 'message').toBe(message);
	},
	1,
);

// The wording of the advice is checked by review. The test checks that it speaks of the sea and
// the coast.
Then('the description advises choosing a point at sea or nearer the coast', (state: State) => {
	const description = descriptionOf(roa11Of(state)).toLowerCase();
	expect(description, 'description').toContain('sea');
	expect(description, 'description').toContain('coast');
});

Then('no items are output', (state: State) => {
	const roa11 = roa11Of(state);
	expect(roa11.ran, 'the node has not run').toBe(true);
	const outputs = Array.isArray(roa11.output) ? (roa11.output as unknown[]) : [];
	const count = outputs.reduce<number>((sum, output) => sum + (Array.isArray(output) ? output.length : 0), 0);
	expect(count, 'number of output items').toBe(0);
});

Then(/^it outputs one item whose "([a-z_.]+)" is "([^"]*)"$/, (state: State, dottedPath: string, text: string) => {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBe(1);
	expect(at((items[0] as Item).json, dottedPath), dottedPath).toBe(text);
});

// Then: the 422 answer (criterion 8)

Then('the description names the seas of Northern and Western Europe as the coverage', (state: State) => {
	expect(descriptionOf(roa11Of(state)), 'description').toContain('Northern and Western Europe');
});
