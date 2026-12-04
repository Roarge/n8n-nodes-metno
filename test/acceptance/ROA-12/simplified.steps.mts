// Step definitions for test/acceptance/ROA-12/simplified.feature (R-FC-02, R-FC-03, R-FC-04,
// R-FC-05, R-OUT-07, R-OUT-08, R-OUT-09). See README.md in this directory.
//
// The node is set up and run by the steps of test/acceptance/ROA-11/forecast.steps.mts: the
// Background credential step, "MET answers with test/fixtures/...", "the node runs for one input
// item" and "the node outputs exactly one item". Those steps keep their state in state.roa11,
// which the steps below fill and read. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const fieldName = '[a-z][a-z0-9_]*';
const literal = '(?:"[^"]*"|-?[0-9]+(?:\\.[0-9]+)?)';
const pair = `${fieldName} ${literal}`;

// The fields every item holds besides its values.
const frame = ['time', 'latitude', 'longitude', 'altitude', 'updated_at', 'units', 'source'];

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
	sent: unknown[];
	ran: boolean;
	output?: unknown;
	failure?: unknown;
}

interface Roa12 {
	// The item that "it" means, counted from 1.
	current?: number;
	// The names of the table in criterion 3 and of the list in criterion 7.
	names?: string[];
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa12?: Roa12;
	info: { scenario: string };
}

type Item = { json: Record<string, unknown> };

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		state.roa8 = { sent: roa11.sent };
	}
	return state.roa11;
}

function roa12Of(state: State): Roa12 {
	state.roa12 ??= {};
	return state.roa12;
}

// The responses criteria 8 and 9 describe, keyed by the name of their scenario.
const describedResponses: Record<string, unknown> = {
	'Misspelled symbol codes pass through, and a value without a unit gets no units entry': {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [10.7522, 59.9139, 10] },
		properties: {
			meta: { updated_at: '2026-12-03T20:29:35Z', units: { precipitation_amount: 'mm' } },
			timeseries: [
				{
					time: '2026-12-04T15:00:00Z',
					data: {
						instant: { details: { air_temperature: -0.5 } },
						next_1_hours: {
							summary: { symbol_code: 'lightssleetshowersandthunder' },
							details: { precipitation_amount: 0.4 },
						},
						next_6_hours: {
							summary: { symbol_code: 'lightssnowshowersandthunder' },
							details: { precipitation_amount: 1.2 },
						},
					},
				},
			],
		},
	},
	'Arrays are kept unchanged': {
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [10.7522, 59.9139, 10] },
		properties: {
			meta: { updated_at: '2026-12-03T20:29:35Z', units: {} },
			timeseries: [
				{ time: '2026-12-04T15:00:00Z', data: { instant: { details: { levels: [1, 2, 3] } } } },
			],
		},
	},
};

// The body MET answered with in this scenario, as parsed JSON.
function answeredBody(roa11: Roa11): Record<string, unknown> {
	const answer = roa11.defaultAnswer;
	expect(answer, 'MET has been given no answer').toBeDefined();
	const { headers, body } = answer as Answer;
	const plain = headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body;
	return JSON.parse(plain.toString('utf8')) as Record<string, unknown>;
}

function answeredSteps(roa11: Roa11): Array<Record<string, unknown>> {
	const properties = answeredBody(roa11).properties as Record<string, unknown>;
	return properties.timeseries as Array<Record<string, unknown>>;
}

function answeredUnits(roa11: Roa11): Record<string, string> {
	const properties = answeredBody(roa11).properties as Record<string, unknown>;
	return (properties.meta as Record<string, unknown>).units as Record<string, string>;
}

// The worked item of section 7 of the specification: the first JSON block in that section.
function workedItem(): Record<string, unknown> {
	const text = readFileSync(repoFile('docs/specification.md'), 'utf8');
	const section = text.slice(text.indexOf('## 7. Output'));
	const match = /```json\n([\s\S]*?)\n```/.exec(section);
	expect(match, 'section 7 of the specification holds no JSON block').not.toBeNull();
	const item = JSON.parse((match as RegExpExecArray)[1] as string) as Record<string, unknown>;
	delete item.source;
	return item;
}

// Reading the output

function outputItems(state: State): Item[] {
	const roa11 = roa11Of(state);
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

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function itemAt(state: State, n: number): Record<string, unknown> {
	const item = outputItems(state)[n - 1];
	expect(item, `output item ${n}`).toBeDefined();
	const json = (item as Item).json;
	expect(isObject(json), `the json of output item ${n} is an object`).toBe(true);
	return json;
}

function currentItem(state: State): Record<string, unknown> {
	const n = roa12Of(state).current ?? 1;
	return itemAt(state, n);
}

function unitsOf(json: Record<string, unknown>): Record<string, unknown> {
	expect(isObject(json.units), 'units is an object').toBe(true);
	return json.units as Record<string, unknown>;
}

function withoutSource(json: Record<string, unknown>): Record<string, unknown> {
	const copy = { ...json };
	delete copy.source;
	return copy;
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// "a, b or c" and "a, b and c" as a list of names.
function nameList(text: string): string[] {
	return text.split(/, | or | and /).map((name) => name.trim());
}

// "name value, name value and name value", with each value a quoted text or a number.
function pairList(text: string): Array<[string, unknown]> {
	const pattern = new RegExp(`(${fieldName}) (${literal})`, 'g');
	return [...text.matchAll(pattern)].map((match) => [match[1] as string, JSON.parse(match[2] as string)]);
}

function expectHolds(json: Record<string, unknown>, name: string, value: unknown): void {
	expect(has(json, name), `the item holds a field named ${name}`).toBe(true);
	expect(json[name], `the value of ${name}`).toStrictEqual(value);
}

// Given

Given('Output set to Simplified', (state: State) => {
	roa11Of(state).common.Output = 'Simplified';
});

Given(
	new RegExp(`^Forecast Get with Detail (Compact|Complete), Latitude ${number}, Longitude ${number} and Altitude ${number}$`),
	(state: State, detail: string, latitude: string, longitude: string, altitude: string) => {
		const roa11 = roa11Of(state);
		roa11.common = { ...roa11.common, Resource: 'Forecast', Operation: 'Get', Detail: detail };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) }];
	},
);

Given(
	new RegExp(`^Forecast Get with Detail (Compact|Complete), Latitude ${number} and Longitude ${number}$`),
	(state: State, detail: string, latitude: string, longitude: string) => {
		const roa11 = roa11Of(state);
		roa11.common = { ...roa11.common, Resource: 'Forecast', Operation: 'Get', Detail: detail };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude) }];
	},
);

Given('MET answers with the response described above', (state: State) => {
	const body = describedResponses[state.info.scenario];
	expect(body, `no response is described for the scenario ${state.info.scenario}`).toBeDefined();
	roa11Of(state).defaultAnswer = {
		statusCode: 200,
		headers: { 'content-type': 'application/json' },
		body: Buffer.from(JSON.stringify(body), 'utf8'),
	};
});

// Then: the items

Then(/^the node outputs exactly (\d+) items$/, (state: State, count: string) => {
	expect(outputItems(state).length, 'number of output items').toBe(Number(count));
});

Then(
	/^the first output item, with source left out, deep-equals the worked item in section 7 of docs\/specification\.md with source left out$/,
	(state: State) => {
		roa12Of(state).current = 1;
		expect(withoutSource(itemAt(state, 1))).toStrictEqual(workedItem());
	},
);

Then(
	/^the time of item n equals properties\.timeseries\[n-1\]\.time of the file for every n from 1 to (\d+)$/,
	(state: State, last: string) => {
		const steps = answeredSteps(roa11Of(state));
		const items = outputItems(state);
		for (let n = 1; n <= Number(last); n++) {
			const item = items[n - 1];
			expect(item, `output item ${n}`).toBeDefined();
			expect((item as Item).json.time, `time of item ${n}`).toBe(steps[n - 1]?.time);
		}
	},
);

Then(
	/^item (\d+) has time "([^"]*)" and item (\d+) has time "([^"]*)"$/,
	(state: State, first: string, firstTime: string, second: string, secondTime: string) => {
		expect(itemAt(state, Number(first)).time, `time of item ${first}`).toBe(firstTime);
		expect(itemAt(state, Number(second)).time, `time of item ${second}`).toBe(secondTime);
	},
);

Then(/^item (\d+) has time "([^"]*)"$/, (state: State, n: string, time: string) => {
	roa12Of(state).current = Number(n);
	expect(itemAt(state, Number(n)).time, `time of item ${n}`).toBe(time);
});

Then(
	new RegExp(`^item (\\d+) has time "([^"]*)" and altitude ${number}$`),
	(state: State, n: string, time: string, altitude: string) => {
		roa12Of(state).current = Number(n);
		const json = itemAt(state, Number(n));
		expect(json.time, `time of item ${n}`).toBe(time);
		expectHolds(json, 'altitude', Number(altitude));
	},
);

Then(
	/^item (\d+) has time "([^"]*)" and holds (\d+) value fields besides time, latitude, longitude, altitude, updated_at, units and source$/,
	(state: State, n: string, time: string, count: string) => {
		roa12Of(state).current = Number(n);
		const json = itemAt(state, Number(n));
		expect(json.time, `time of item ${n}`).toBe(time);
		const values = Object.keys(json).filter((key) => !frame.includes(key));
		expect(values.length, `number of value fields in item ${n}: ${values.join(', ')}`).toBe(Number(count));
	},
);

Then(
	new RegExp(`^every item has (${pair}(?:(?:, | and )${pair})*)$`),
	(state: State, list: string) => {
		const pairs = pairList(list);
		outputItems(state).forEach((item, index) => {
			for (const [name, value] of pairs) {
				expect((item as Item).json[name], `${name} of item ${index + 1}`).toStrictEqual(value);
			}
		});
	},
);

Then(
	/^item (\d+) holds, besides source, exactly time, latitude, longitude, altitude, updated_at, units and these values:$/,
	(state: State, n: string, table: DataTable) => {
		const roa12 = roa12Of(state);
		roa12.current = Number(n);
		const json = itemAt(state, Number(n));
		const rows = table.raw().map((row) => [String(row[0]).trim(), JSON.parse(String(row[1]).trim())] as const);
		roa12.names = rows.map(([name]) => name);
		const expectedKeys = ['time', 'latitude', 'longitude', 'altitude', 'updated_at', 'units', ...roa12.names];
		expect(Object.keys(withoutSource(json)).sort(), `fields of item ${n} besides source`).toEqual(
			[...expectedKeys].sort(),
		);
		for (const [name, value] of rows) {
			expect(json[name], `the value of ${name}`).toStrictEqual(value);
		}
	},
);

Then('its units holds exactly the six entries for these values', (state: State) => {
	const names = roa12Of(state).names;
	expect(names, 'no values were named before').toBeDefined();
	expect((names as string[]).length, 'number of values named before').toBe(6);
	const metUnits = answeredUnits(roa11Of(state));
	const expected = Object.fromEntries((names as string[]).map((name) => [name, metUnits[name]]));
	expect(unitsOf(currentItem(state))).toStrictEqual(expected);
});

Then(
	/^item (\d+) holds these fields and units entries:$/,
	(state: State, n: string, table: DataTable) => {
		roa12Of(state).current = Number(n);
		const json = itemAt(state, Number(n));
		const units = unitsOf(json);
		const rows = table.hashes();
		expect(rows.length, 'rows of the table').toBeGreaterThan(0);
		for (const row of rows) {
			const name = String(row.field).trim();
			expectHolds(json, name, JSON.parse(String(row.value).trim()));
			const unit = String(row['unit in units']).trim();
			if (unit === 'none') {
				expect(has(units, name), `units has no entry for ${name}`).toBe(false);
			} else {
				expect(units[name], `units.${name}`).toBe(unit);
			}
		}
	},
);

Then(
	new RegExp(`^(?:so )?it holds (${pair}(?:(?:, | and )${pair})*)$`),
	(state: State, list: string) => {
		const json = currentItem(state);
		for (const [name, value] of pairList(list)) {
			expectHolds(json, name, value);
		}
	},
);

Then(
	new RegExp(`^it holds (${fieldName}) (${literal}) with units\\.(${fieldName}) "([^"]*)"$`),
	(state: State, name: string, value: string, unitName: string, unit: string) => {
		const json = currentItem(state);
		expectHolds(json, name, JSON.parse(value));
		expect(unitsOf(json)[unitName], `units.${unitName}`).toBe(unit);
	},
);

Then(/^units holds no entry for (.+)$/, (state: State, list: string) => {
	const units = unitsOf(currentItem(state));
	for (const name of nameList(list)) {
		expect(has(units, name), `units has an entry for ${name}`).toBe(false);
	}
});

Then(
	new RegExp(`^it holds no field whose name starts with (${fieldName}(?: or ${fieldName})*)$`),
	(state: State, list: string) => {
		const prefixes = nameList(list);
		const found = Object.keys(currentItem(state)).filter((key) => prefixes.some((prefix) => key.startsWith(prefix)));
		expect(found, `fields starting with ${prefixes.join(' or ')}`).toEqual([]);
	},
);

Then(
	new RegExp(`^it holds (${fieldName}) (${literal}) and no other field whose name starts with (${fieldName})$`),
	(state: State, name: string, value: string, prefix: string) => {
		const json = currentItem(state);
		expectHolds(json, name, JSON.parse(value));
		const found = Object.keys(json).filter((key) => key.startsWith(prefix));
		expect(found, `fields starting with ${prefix}`).toEqual([name]);
	},
);

Then(
	/^no item holds a field named (.+), not even with the value null or 0$/,
	(state: State, list: string) => {
		const names = nameList(list);
		roa12Of(state).names = names;
		const items = outputItems(state);
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		items.forEach((item, index) => {
			for (const name of names) {
				expect(has((item as Item).json, name), `item ${index + 1} holds a field named ${name}`).toBe(false);
			}
		});
	},
);

Then("no item's units holds an entry for any of those names", (state: State) => {
	const names = roa12Of(state).names;
	expect(names, 'no names were given before').toBeDefined();
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => {
		const units = (item as Item).json.units;
		expect(isObject(units), `units of item ${index + 1} is an object`).toBe(true);
		for (const name of names as string[]) {
			expect(has(units as Record<string, unknown>, name), `units of item ${index + 1} has an entry for ${name}`).toBe(
				false,
			);
		}
	});
});

Then(/^its units is exactly (\{.*\})$/, (state: State, expected: string) => {
	expect(unitsOf(currentItem(state))).toStrictEqual(JSON.parse(expected));
});

Then(
	new RegExp(`^it holds (${fieldName}) equal to the array (\\[.*\\])$`),
	(state: State, name: string, array: string) => {
		const json = currentItem(state);
		expect(Array.isArray(json[name]), `${name} is an array`).toBe(true);
		expectHolds(json, name, JSON.parse(array));
	},
);

Then(/^it holds no field named (.+)$/, (state: State, list: string) => {
	const json = currentItem(state);
	for (const name of nameList(list)) {
		expect(has(json, name), `the item holds a field named ${name}`).toBe(false);
	}
});
