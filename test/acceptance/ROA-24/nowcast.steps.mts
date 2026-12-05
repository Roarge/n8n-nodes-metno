// Step definitions for test/acceptance/ROA-24/nowcast.feature (R-NC-01, R-NC-02, R-NC-03, and
// R-ER-04 for Nowcast). See README.md in this directory for what the tests rely on.
//
// The node is set up and run by steps defined elsewhere, which keep their state in state.roa11:
// the Background credential step and "MET answers with test/fixtures/....json" of ROA-11,
// "MET answers with test/fixtures/....txt" and "the node runs" of ROA-21 (a copy of the ROA-11
// runner with Continue On Fail off), "exactly one request is sent" of ROA-7, "it is a GET to ..."
// and "its query parameters are exactly ..." of ROA-11, "the node outputs exactly 23 items" and
// "item 1 has time ... and item 23 has time ..." of ROA-12, and "the item fails with an API
// error", "the failure cause is ..." and "the message is ..." of ROA-21. The steps below fill
// that state before the run and read it afterwards. Nothing here reaches the network.

import { gunzipSync } from 'node:zlib';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const fieldName = '[a-z][a-z0-9_]*';
const literal = '(?:"[^"]*"|-?[0-9]+(?:\\.[0-9]+)?)';
const pair = `${fieldName} ${literal}`;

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
	sent: unknown[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
}

type Item = { json: Record<string, unknown> };

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		// Read by the shared step "exactly one request is sent" (test/acceptance/ROA-7 and ROA-8).
		state.roa8 = { sent: roa11.sent };
	}
	return state.roa11;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// The response criterion 5 describes, with the radar coverage of the scenario.
function describedResponse(coverage: string): unknown {
	return {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [5.3221, 60.3913, 4] },
		properties: {
			meta: {
				updated_at: '2026-12-03T21:12:04Z',
				units: { air_temperature: 'celsius', precipitation_rate: 'mm/h' },
				radar_coverage: coverage,
			},
			timeseries: [
				{ time: '2026-12-03T21:15:00Z', data: { instant: { details: { air_temperature: 8.4 } } } },
				{ time: '2026-12-03T21:20:00Z', data: { instant: { details: {} } } },
			],
		},
	};
}

// The body MET answered with in this scenario, as parsed JSON.
function answeredSteps(roa11: Roa11): Array<Record<string, unknown>> {
	const answer = roa11.defaultAnswer;
	expect(answer, 'MET has been given no answer').toBeDefined();
	const { headers, body } = answer as Answer;
	const plain = headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body;
	const parsed = JSON.parse(plain.toString('utf8')) as { properties: { timeseries: Array<Record<string, unknown>> } };
	return parsed.properties.timeseries;
}

// The names R-OUT-07 gives the values of one time step: the path inside the step with the
// segments data, instant, details and summary dropped and the rest joined with _.
function flattenedNames(value: unknown, path: string[] = []): string[] {
	if (!isObject(value)) {
		return [path.filter((segment) => !['data', 'instant', 'details', 'summary'].includes(segment)).join('_')];
	}
	return Object.entries(value).flatMap(([key, inner]) => flattenedNames(inner, [...path, key]));
}

// Reading the output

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

function jsonOf(item: Item | undefined, n: number): Record<string, unknown> {
	expect(item, `output item ${n}`).toBeDefined();
	const json = (item as Item).json;
	expect(isObject(json), `the json of output item ${n} is an object`).toBe(true);
	return json;
}

function itemAt(roa11: Roa11, n: number): Record<string, unknown> {
	return jsonOf(outputItems(roa11)[n - 1], n);
}

function unitsOf(json: Record<string, unknown>, n: number): Record<string, unknown> {
	expect(isObject(json.units), `units of item ${n} is a plain object`).toBe(true);
	return json.units as Record<string, unknown>;
}

function expectHolds(json: Record<string, unknown>, n: number, name: string, value: unknown): void {
	expect(has(json, name), `item ${n} holds a field named ${name}`).toBe(true);
	expect(json[name], `the value of ${name} in item ${n}`).toStrictEqual(value);
}

// "name value, name value and name value", with each value a quoted text or a number.
function pairList(text: string): Array<[string, unknown]> {
	const pattern = new RegExp(`(${fieldName}) (${literal})`, 'g');
	return [...text.matchAll(pattern)].map((match) => [match[1] as string, JSON.parse(match[2] as string)]);
}

function apiFailure(roa11: Roa11): { description?: unknown } {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	return roa11.failure as { description?: unknown };
}

// Given

Given(
	new RegExp(`^Nowcast Get with Latitude ${number}, Longitude ${number} and Altitude (?:${number}|\\(empty\\))$`),
	(state: State, latitude: string, longitude: string, altitude: string | null | undefined) => {
		const roa11 = roa11Of(state);
		roa11.common = { Resource: 'Nowcast', Operation: 'Get' };
		const item: Record<string, string | number> = { Latitude: Number(latitude), Longitude: Number(longitude) };
		// An unmatched group, "(empty)", arrives as null or undefined. Altitude is then not set.
		if (typeof altitude === 'string' && altitude !== '') {
			item.Altitude = Number(altitude);
		}
		roa11.items = [item];
	},
);

Given(
	new RegExp(`^Nowcast Get with Latitude ${number}, Longitude ${number} and Output (Simplified)$`),
	(state: State, latitude: string, longitude: string, output: string) => {
		const roa11 = roa11Of(state);
		roa11.common = { Resource: 'Nowcast', Operation: 'Get', Output: output };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude) }];
	},
);

Given(
	/^MET answers with the response described above with radar_coverage "([^"]*)"$/,
	(state: State, coverage: string) => {
		const body = Buffer.from(JSON.stringify(describedResponse(coverage)), 'utf8');
		roa11Of(state).defaultAnswer = {
			statusCode: 200,
			headers: { 'content-type': 'application/json', 'content-length': String(body.length) },
			body,
		};
	},
);

// Then: criterion 2

Then(/^item (\d+) holds these values and units entries:$/, (state: State, n: string, table: DataTable) => {
	const json = itemAt(roa11Of(state), Number(n));
	const units = unitsOf(json, Number(n));
	const rows = table.raw().map((row) => row.map((cell) => String(cell).trim()));
	const [header, ...body] = rows;
	expect(header, 'table header').toEqual(['field', 'value', 'unit in units']);
	expect(body.length, 'table rows').toBeGreaterThan(0);
	for (const [field, value, unit] of body as Array<[string, string, string]>) {
		expectHolds(json, Number(n), field, JSON.parse(value) as unknown);
		if (unit === 'none') {
			expect(has(units, field), `units of item ${n} holds no entry for ${field}`).toBe(false);
		} else {
			expect(has(units, field), `units of item ${n} holds an entry for ${field}`).toBe(true);
			expect(units[field], `units.${field} of item ${n}`).toBe(unit);
		}
	}
});

// Then: criterion 3

Then(/^each of the (\d+) output items holds radar_coverage "([^"]*)"$/, (state: State, count: string, coverage: string) => {
	const items = outputItems(roa11Of(state));
	expect(items.length, 'number of output items').toBe(Number(count));
	items.forEach((item, index) => {
		expectHolds(jsonOf(item, index + 1), index + 1, 'radar_coverage', coverage);
	});
});

Then("no item's units holds an entry for radar_coverage", (state: State) => {
	const items = outputItems(roa11Of(state));
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => {
		const units = unitsOf(jsonOf(item, index + 1), index + 1);
		expect(has(units, 'radar_coverage'), `units of item ${index + 1} holds an entry for radar_coverage`).toBe(false);
	});
});

// Then: criteria 4 and 5

Then('the node does not fail', (state: State) => {
	outputItems(roa11Of(state));
});

Then(
	new RegExp(`^item (\\d+) has time "([^"]*)", (${pair}(?:, ${pair})* and ${pair})$`),
	(state: State, n: string, time: string, list: string) => {
		const json = itemAt(roa11Of(state), Number(n));
		expect(json.time, `time of item ${n}`).toBe(time);
		for (const [name, value] of pairList(list)) {
			expectHolds(json, Number(n), name, value);
		}
	},
);

Then(
	new RegExp(`^item (\\d+) has time "([^"]*)", (${pair}(?:, ${pair})*) and units exactly (\\{.*\\})$`),
	(state: State, n: string, time: string, list: string, units: string) => {
		const json = itemAt(roa11Of(state), Number(n));
		expect(json.time, `time of item ${n}`).toBe(time);
		for (const [name, value] of pairList(list)) {
			expectHolds(json, Number(n), name, value);
		}
		expect(unitsOf(json, Number(n)), `units of item ${n}`).toStrictEqual(JSON.parse(units) as unknown);
	},
);

// The values of item 1 are the values of the first time step MET sent, named by R-OUT-07.
Then(
	new RegExp(
		`^item (\\d+) holds no (${fieldName}(?:, ${fieldName})*) or other value of item 1 apart from (${fieldName})$`,
	),
	(state: State, n: string, list: string, kept: string) => {
		const roa11 = roa11Of(state);
		const json = itemAt(roa11, Number(n));
		const firstStep = answeredSteps(roa11)[0] as Record<string, unknown>;
		const values = flattenedNames(firstStep.data, ['data']);
		const named = list.split(', ');
		for (const name of named) {
			expect(values, `the first step MET sent holds ${name}`).toContain(name);
		}
		for (const name of [...new Set([...named, ...values])].filter((name) => name !== kept)) {
			expect(has(json, name), `item ${n} holds a field named ${name}`).toBe(false);
		}
	},
);

Then(/^the units of item (\d+) is exactly (\{.*\})$/, (state: State, n: string, units: string) => {
	const json = itemAt(roa11Of(state), Number(n));
	expect(unitsOf(json, Number(n)), `units of item ${n}`).toStrictEqual(JSON.parse(units) as unknown);
});

Then(
	new RegExp(`^items (\\d+) to (\\d+) likewise each hold (${fieldName}) and radar_coverage "([^"]*)"$`),
	(state: State, from: string, to: string, name: string, coverage: string) => {
		const roa11 = roa11Of(state);
		const items = outputItems(roa11);
		const steps = answeredSteps(roa11);
		expect(items.length, 'number of output items').toBeGreaterThanOrEqual(Number(to));
		for (let n = Number(from); n <= Number(to); n += 1) {
			const json = jsonOf(items[n - 1], n);
			const step = steps[n - 1] as { data: { instant: { details: Record<string, unknown> } } };
			expectHolds(json, n, name, step.data.instant.details[name]);
			expectHolds(json, n, 'radar_coverage', coverage);
		}
	},
);

Then('it outputs exactly two items', (state: State) => {
	expect(outputItems(roa11Of(state)).length, 'number of output items').toBe(2);
});

Then(
	new RegExp(`^neither item holds (${fieldName}), not even with the value null or 0$`),
	(state: State, name: string) => {
		const items = outputItems(roa11Of(state));
		expect(items.length, 'number of output items').toBe(2);
		items.forEach((item, index) => {
			expect(has(jsonOf(item, index + 1), name), `item ${index + 1} holds a field named ${name}`).toBe(false);
		});
	},
);

// Then: criterion 6

Then(
	/^the description names (\w+), (\w+), (\w+) and (\w+) as the coverage$/,
	(state: State, ...words: string[]) => {
		const description = apiFailure(roa11Of(state)).description;
		expect(typeof description, 'the error has a description').toBe('string');
		for (const word of words.slice(0, 4)) {
			expect(description, 'description').toContain(word);
		}
	},
);
