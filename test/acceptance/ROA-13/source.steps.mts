// Step definitions for test/acceptance/ROA-13/source.feature (R-OUT-04, R-OUT-05, R-OUT-06).
// See README.md in this directory for what the tests rely on.
//
// The node is set up and run by the steps of test/acceptance/ROA-11/forecast.steps.mts: the
// Background credential step, the Raw Given step, "MET answers with test/fixtures/..." and "the
// node runs for one input item". Those steps keep their state in state.roa11, which the steps
// below fill and read. The clock is set at the moment the fake HTTP helper hands over MET's
// answer, and stays there for the rest of the run. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { After, Given, Then, type DataTable } from 'quickpickle';
import { expect, vi } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const instantPattern = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';

// An ISO 8601 date and time in UTC, with or without fractions of a second.
const isoUtc = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?Z$/;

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

interface Roa13 {
	// The instant the clock reads from the moment MET's answer is handed over.
	receivedAt?: string;
	// Whether these steps put the clock on vitest's fake Date.
	fakeClock?: boolean;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa13?: Roa13;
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

function roa13Of(state: State): Roa13 {
	state.roa13 ??= {};
	return state.roa13;
}

// The clock

function setClock(roa13: Roa13, instant: string): void {
	if (!vi.isFakeTimers()) {
		vi.useFakeTimers({ toFake: ['Date'] });
	}
	roa13.fakeClock = true;
	vi.setSystemTime(new Date(instant));
}

// The ROA-11 runner reads defaultAnswer when its fake HTTP helper answers a request, which is the
// moment the response is received. From then on the clock reads the instant of the scenario.
function setClockOnReceipt(roa11: Roa11, roa13: Roa13): void {
	let stored = roa11.defaultAnswer;
	Object.defineProperty(roa11, 'defaultAnswer', {
		configurable: true,
		enumerable: true,
		get(): Answer | undefined {
			if (roa11.ran && roa13.receivedAt !== undefined) {
				setClock(roa13, roa13.receivedAt);
			}
			return stored;
		},
		set(answer: Answer | undefined) {
			stored = answer;
		},
	});
}

After(async (state: State) => {
	if (state.roa13?.fakeClock === true) {
		vi.useRealTimers();
		state.roa13.fakeClock = false;
	}
});

// The response criterion 4 describes, keyed by the name of its scenario.
function roa13DescribedAnswer(): Answer {
	return {
		statusCode: 200,
		headers: { 'content-type': 'application/json', date: 'Thu, 03 Dec 2026 21:18:28 GMT' },
		body: readFileSync(repoFile('test/fixtures/locationforecast/lf-compact-bergen.json')),
	};
}

// The step "MET answers with the response described above" is also defined by
// test/acceptance/ROA-12/simplified.steps.mts, which knows only the responses of its own
// scenarios. It is defined here with priority 1, and gives ROA-12's scenarios the same answers as
// ROA-12 does, copied unchanged from that file.
const roa12DescribedResponses: Record<string, unknown> = {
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

const roa13Scenario = 'Missing Expires and Last-Modified give null';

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

function itemsWithCount(state: State, count: number): Item[] {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBe(count);
	return items;
}

// Every output item, of which there must be at least one.
function everyItem(state: State): Item[] {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	return items;
}

function sourceOf(item: Item, n: number): Record<string, unknown> {
	const source = item.json.source;
	expect(
		source !== null && typeof source === 'object' && !Array.isArray(source),
		`item ${n} has a source object`,
	).toBe(true);
	return source as Record<string, unknown>;
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// A fetchedAt value: an ISO 8601 UTC string that denotes the instant given.
function expectDenotes(value: unknown, instant: string, label: string): void {
	expect(typeof value, `${label} is a string`).toBe('string');
	expect(value as string, `${label} is an ISO 8601 UTC string`).toMatch(isoUtc);
	expect(Date.parse(value as string), `the instant ${label} denotes`).toBe(Date.parse(instant));
}

// The expected source: field name and either an exact value or an instant that fetchedAt denotes.
type Expected = { exact: unknown } | { instant: string };

const instantCell = new RegExp(`^an ISO 8601 UTC string for ${instantPattern}$`);

function expectedFromCell(cell: string): Expected {
	const match = instantCell.exec(cell.trim());
	if (match !== null) {
		return { instant: match[1] as string };
	}
	return { exact: JSON.parse(cell.trim()) as unknown };
}

// The table of scenario 1.
const scenario1Source: Array<[string, Expected]> = [
	['fetchedAt', { instant: '2026-12-03T21:18:29Z' }],
	['revalidatedAt', { exact: null }],
	['expires', { exact: '2026-12-03T21:48:52Z' }],
	['lastModified', { exact: '2026-12-03T21:18:28Z' }],
	['fromStore', { exact: false }],
	['product', { exact: 'locationforecast/2.0' }],
	['attribution', { exact: 'Data from MET Norway' }],
	['licenceUrl', { exact: 'https://api.met.no/license_data.html' }],
];

function expectExactSource(source: Record<string, unknown>, expected: Array<[string, Expected]>, n: number): void {
	expect(Object.keys(source).sort(), `the fields of the source of item ${n}`).toEqual(
		expected.map(([field]) => field).sort(),
	);
	for (const [field, want] of expected) {
		const label = `source.${field} of item ${n}`;
		if ('instant' in want) {
			expectDenotes(source[field], want.instant, label);
		} else {
			expect(source[field], label).toStrictEqual(want.exact);
		}
	}
}

function expectNoDerived(source: Record<string, unknown>, n: number): void {
	expect(has(source, 'derived'), `the source of item ${n} holds derived`).toBe(false);
	expect(has(source, 'derivedNote'), `the source of item ${n} holds derivedNote`).toBe(false);
}

// Given

Given(
	new RegExp(
		`^Forecast Get with Detail (Compact|Complete), Latitude ${number}, Longitude ${number}, Altitude ${number} and Output (Simplified)$`,
	),
	(state: State, detail: string, latitude: string, longitude: string, altitude: string, output: string) => {
		const roa11 = roa11Of(state);
		roa11.common = { Resource: 'Forecast', Operation: 'Get', Detail: detail, Output: output };
		roa11.items = [{ Latitude: Number(latitude), Longitude: Number(longitude), Altitude: Number(altitude) }];
	},
);

Given(
	new RegExp(`^the clock reads ${instantPattern} when the response is received$`),
	(state: State, instant: string) => {
		const roa13 = roa13Of(state);
		roa13.receivedAt = instant;
		setClockOnReceipt(roa11Of(state), roa13);
	},
);

Given(
	'MET answers with the response described above',
	(state: State) => {
		const scenario = state.info.scenario;
		if (scenario === roa13Scenario) {
			roa11Of(state).defaultAnswer = roa13DescribedAnswer();
			return;
		}
		const body = roa12DescribedResponses[scenario];
		expect(body, `no response is described for the scenario ${scenario}`).toBeDefined();
		roa11Of(state).defaultAnswer = {
			statusCode: 200,
			headers: { 'content-type': 'application/json' },
			body: Buffer.from(JSON.stringify(body), 'utf8'),
		};
	},
	1,
);

// Then

Then(
	/^each of the (\d+) output items has a source object with exactly these fields:$/,
	(state: State, count: string, table: DataTable) => {
		const expected = table
			.hashes()
			.map((row) => [String(row.field).trim(), expectedFromCell(String(row.value))] as [string, Expected]);
		expect(expected.length, 'rows of the table').toBe(8);
		itemsWithCount(state, Number(count)).forEach((item, index) => {
			expectExactSource(sourceOf(item, index + 1), expected, index + 1);
		});
	},
);

Then("no item's source holds derived or derivedNote", (state: State) => {
	everyItem(state).forEach((item, index) => {
		expectNoDerived(sourceOf(item, index + 1), index + 1);
	});
});

Then(
	'the single output item has a source object with exactly the fields and values of scenario 1',
	(state: State) => {
		const [item] = itemsWithCount(state, 1);
		expectExactSource(sourceOf(item as Item, 1), scenario1Source, 1);
	},
);

Then('its source holds neither derived nor derivedNote', (state: State) => {
	const [item] = itemsWithCount(state, 1);
	expectNoDerived(sourceOf(item as Item, 1), 1);
});

Then(
	new RegExp(`^every one of the (\\d+) output items has source\\.fetchedAt denoting ${instantPattern}$`),
	(state: State, count: string, instant: string) => {
		itemsWithCount(state, Number(count)).forEach((item, index) => {
			expectDenotes(sourceOf(item, index + 1).fetchedAt, instant, `source.fetchedAt of item ${index + 1}`);
		});
	},
);

Then(new RegExp(`^source\\.fetchedAt denotes ${instantPattern}$`), (state: State, instant: string) => {
	everyItem(state).forEach((item, index) => {
		expectDenotes(sourceOf(item, index + 1).fetchedAt, instant, `source.fetchedAt of item ${index + 1}`);
	});
});

// "source.a is X", "source.a is X and source.b is Y", and "every output item has source.a X and
// source.b Y", each checked in every output item. X is a quoted text, null, true or false.
const sourceValue = '(?:"[^"]*"|null|true|false)';
const sourceIs = `source\\.[A-Za-z]+ is ${sourceValue}`;
const sourceHas = `source\\.[A-Za-z]+ ${sourceValue}`;

function expectEverySource(state: State, pairs: Array<[string, unknown]>): void {
	everyItem(state).forEach((item, index) => {
		const source = sourceOf(item, index + 1);
		for (const [field, value] of pairs) {
			expect(has(source, field), `the source of item ${index + 1} holds ${field}`).toBe(true);
			expect(source[field], `source.${field} of item ${index + 1}`).toStrictEqual(value);
		}
	});
}

function sourcePairs(text: string, separator: string): Array<[string, unknown]> {
	const pattern = new RegExp(`source\\.([A-Za-z]+)${separator}(${sourceValue})`, 'g');
	return [...text.matchAll(pattern)].map((match) => [match[1] as string, JSON.parse(match[2] as string) as unknown]);
}

Then(new RegExp(`^(${sourceIs}(?: and ${sourceIs})*)$`), (state: State, text: string) => {
	expectEverySource(state, sourcePairs(text, ' is '));
});

Then(new RegExp(`^every output item has (${sourceHas}(?: and ${sourceHas})*)$`), (state: State, text: string) => {
	expectEverySource(state, sourcePairs(text, ' '));
});
