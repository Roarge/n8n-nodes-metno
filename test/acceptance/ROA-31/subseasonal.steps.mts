// Step definitions for test/acceptance/ROA-31/subseasonal.feature (R-SS-01, and R-ER-04 for
// Subseasonal Forecast). See README.md in this directory for what the tests rely on.
//
// The node is set up and run by steps defined elsewhere, which keep their state in state.roa11:
// the Background credential step, "MET answers with test/fixtures/....json", "it is a GET to ..."
// and "its query parameters are exactly ..." of ROA-11, "MET answers with test/fixtures/....txt",
// "the node runs", "the item fails with an API error", "the failure cause is ..." and "the
// message is ..." of ROA-21, "exactly one request is sent" of ROA-7, "the node outputs exactly 26
// items", "the time of item n equals ...", "item 1 has time ... and item 26 has time ..." and
// "item 20 has time ..." of ROA-12, and "item 1 holds these values and units entries:" and "the
// description names ... as the coverage" of ROA-24. The steps below fill that state before the
// run and read it afterwards. Nothing here reaches the network.

import { Given, Then } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const fieldName = '[a-z][a-z0-9_]*';

// The fields an item may hold besides its values (as in ROA-12).
const frame = ['time', 'latitude', 'longitude', 'altitude', 'updated_at', 'units', 'source'];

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

function unitsOf(json: Record<string, unknown>, n: number): Record<string, unknown> {
	expect(isObject(json.units), `units of item ${n} is a plain object`).toBe(true);
	return json.units as Record<string, unknown>;
}

// Items from..to, which must all exist.
function itemRange(roa11: Roa11, from: number, to: number): Array<[number, Record<string, unknown>]> {
	const items = outputItems(roa11);
	expect(items.length, 'number of output items').toBeGreaterThanOrEqual(to);
	const range: Array<[number, Record<string, unknown>]> = [];
	for (let n = from; n <= to; n += 1) {
		range.push([n, jsonOf(items[n - 1], n)]);
	}
	return range;
}

// Given

function setUp(state: State, output: string | undefined, item: Record<string, string | number>): void {
	const roa11 = roa11Of(state);
	roa11.common = { Resource: 'Subseasonal Forecast', Operation: 'Get' };
	if (output !== undefined) {
		roa11.common.Output = output;
	}
	roa11.items = [item];
}

Given(
	new RegExp(`^Subseasonal Forecast Get with Latitude ${number}, Longitude ${number} and Altitude (?:${number}|\\(empty\\))$`),
	(state: State, latitude: string, longitude: string, altitude: string | null | undefined) => {
		const item: Record<string, string | number> = { Latitude: Number(latitude), Longitude: Number(longitude) };
		// An unmatched group, "(empty)", arrives as null or undefined. Altitude is then not set.
		if (typeof altitude === 'string' && altitude !== '') {
			item.Altitude = Number(altitude);
		}
		setUp(state, undefined, item);
	},
);

Given(
	new RegExp(
		`^Subseasonal Forecast Get with Latitude ${number}, Longitude ${number}, Altitude ${number} and Output (Simplified)$`,
	),
	(state: State, latitude: string, longitude: string, altitude: string, output: string) => {
		setUp(state, output, { Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) });
	},
);

Given(
	new RegExp(`^Subseasonal Forecast Get with Latitude ${number}, Longitude ${number} and Output (Simplified)$`),
	(state: State, latitude: string, longitude: string, output: string) => {
		setUp(state, output, { Latitude: Number(latitude), Longitude: Number(longitude) });
	},
);

// Then: criterion 2

Then(
	new RegExp(
		`^item (\\d+) holds (\\d+) values, (\\d+) whose names start with (${fieldName}) and (\\d+) whose names start with (${fieldName})$`,
	),
	(state: State, n: string, total: string, firstCount: string, firstPrefix: string, secondCount: string, secondPrefix: string) => {
		const [[, json]] = itemRange(roa11Of(state), Number(n), Number(n)) as [[number, Record<string, unknown>]];
		const values = Object.keys(json).filter((key) => !frame.includes(key));
		expect(values.length, `number of values in item ${n}: ${values.join(', ')}`).toBe(Number(total));
		const first = values.filter((key) => key.startsWith(firstPrefix));
		const second = values.filter((key) => key.startsWith(secondPrefix));
		expect(first.length, `values of item ${n} whose names start with ${firstPrefix}: ${first.join(', ')}`).toBe(
			Number(firstCount),
		);
		expect(second.length, `values of item ${n} whose names start with ${secondPrefix}: ${second.join(', ')}`).toBe(
			Number(secondCount),
		);
	},
);

// Then: criterion 3

Then(
	new RegExp(`^items (\\d+) to (\\d+) each hold (${fieldName})$`),
	(state: State, from: string, to: string, name: string) => {
		for (const [n, json] of itemRange(roa11Of(state), Number(from), Number(to))) {
			expect(has(json, name), `item ${n} holds a field named ${name}`).toBe(true);
		}
	},
);

Then(
	new RegExp(`^items (\\d+) to (\\d+) hold no field whose name starts with (${fieldName}) and no units entry for one$`),
	(state: State, from: string, to: string, prefix: string) => {
		for (const [n, json] of itemRange(roa11Of(state), Number(from), Number(to))) {
			const fields = Object.keys(json).filter((key) => key.startsWith(prefix));
			expect(fields, `fields of item ${n} whose names start with ${prefix}`).toEqual([]);
			const entries = Object.keys(unitsOf(json, n)).filter((key) => key.startsWith(prefix));
			expect(entries, `units entries of item ${n} whose names start with ${prefix}`).toEqual([]);
		}
	},
);

Then(
	new RegExp(`^item (\\d+) holds (${fieldName}) ${number} with unit "([^"]*)"$`),
	(state: State, n: string, name: string, value: string, unit: string) => {
		const [[, json]] = itemRange(roa11Of(state), Number(n), Number(n)) as [[number, Record<string, unknown>]];
		expect(has(json, name), `item ${n} holds a field named ${name}`).toBe(true);
		expect(json[name], `the value of ${name} in item ${n}`).toStrictEqual(Number(value));
		const units = unitsOf(json, Number(n));
		expect(has(units, name), `units of item ${n} holds an entry for ${name}`).toBe(true);
		expect(units[name], `units.${name} of item ${n}`).toBe(unit);
	},
);
