// Step definitions for test/acceptance/ROA-19/sun-moon-utc.feature (R-SM-05, R-SM-06, R-OUT-06).
// See README.md in this directory for what the tests rely on.
//
// The node is set up and run by the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, which keeps its state in state.roa11. The steps
// "the Sun and Moon resource with operation ..." and "MET answers with the recorded response ..."
// are those of test/acceptance/ROA-18/sun-moon.steps.mts. The steps below fill the ROA-11 state
// for the described answers and read the output afterwards. Nothing here reaches the network.
//
// Two texts here also match steps of other issues: "the X item holds ..." (ROA-18) and
// "it holds ..." (ROA-12). They are defined here with priority 1.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const fixture = '(test\\/fixtures\\/[^ ]+\\.json)';
const described = `^MET answers with status 200, content type application\\/json and the body of ${fixture} with `;

const derivedNote =
	'Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.';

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

// The parameters of one item as the ROA-11 runner holds them (class ItemParameters there).
interface ItemParameters {
	shownByDisplayName(displayName: string): { name?: unknown };
	set(name: string, value: unknown): void;
}

interface Roa19 {
	// The event of the item the last "the X item holds" step read, for "it holds".
	event?: string;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa7?: { sent: unknown[]; attempted: boolean };
	roa19?: Roa19;
}

type Item = { json: Record<string, unknown> };

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		state.roa8 = { sent: roa11.sent };
		const roa7 = { sent: roa11.sent } as { sent: unknown[]; attempted: boolean };
		Object.defineProperty(roa7, 'attempted', { get: () => roa11.ran, enumerable: true });
		state.roa7 = roa7;
	}
	return state.roa11;
}

function roa19Of(state: State): Roa19 {
	state.roa19 ??= {};
	return state.roa19;
}

// The one input item with Latitude and Longitude, set by the ROA-11 runner, and Date and Offset,
// set here by display name right after the runner has set the others. This is the same as in
// test/acceptance/ROA-18/sun-moon.steps.mts.
function setItem(state: State, latitude: string, longitude: string, texts: Array<[string, string]>): void {
	const items: Array<Record<string, string | number>> = [{ Latitude: latitude, Longitude: longitude }];
	Object.defineProperty(items, 'map', {
		value<T>(this: unknown[], callback: (value: unknown, index: number, array: unknown[]) => T): T[] {
			return Array.prototype.map.call(this, (value: unknown, index: number, array: unknown[]) => {
				const result = callback(value, index, array);
				if (
					result !== null &&
					typeof result === 'object' &&
					typeof (result as Partial<ItemParameters>).shownByDisplayName === 'function'
				) {
					const parameters = result as unknown as ItemParameters;
					for (const [displayName, text] of texts) {
						parameters.set(String(parameters.shownByDisplayName(displayName).name), text);
					}
				}
				return result;
			}) as T[];
		},
	});
	roa11Of(state).items = items;
}

// Latitude, Longitude, Date and Offset come from the query of the request in the .meta.json
// file of the recording the described body is made from, as in ROA-18.
function setItemFromRecording(state: State, file: string): void {
	const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as {
		request: { path: string };
	};
	const query = new URLSearchParams(meta.request.path.split('?')[1] ?? '');
	const latitude = query.get('lat');
	const longitude = query.get('lon');
	const date = query.get('date');
	expect(latitude !== null && longitude !== null && date !== null, `the query recorded for ${file}`).toBe(true);
	setItem(state, latitude as string, longitude as string, [
		['Date', date as string],
		['Offset', query.get('offset') ?? ''],
	]);
}

function readFixture(file: string): Record<string, unknown> {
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

// Sets the value at a dotted path of the body, which must already be there in the recording.
function replaceAt(body: Record<string, unknown>, path: string, value: unknown): void {
	const keys = path.split('.');
	const last = keys.pop() as string;
	let current: Record<string, unknown> = body;
	for (const key of keys) {
		const next = current[key];
		expect(next !== null && typeof next === 'object', `the fixture has no object at ${key} of ${path}`).toBe(true);
		current = next as Record<string, unknown>;
	}
	expect(current, `the fixture has nothing at ${path}`).toHaveProperty(last);
	current[last] = value;
}

function describedAnswer(state: State, file: string, path: string, value: unknown): void {
	const body = readFixture(file);
	replaceAt(body, path, value);
	setItemFromRecording(state, file);
	roa11Of(state).defaultAnswer = jsonAnswer(body);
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
			expect(json !== null && typeof json === 'object', 'an output item has no json object').toBe(true);
			items.push(item as Item);
		}
	}
	return items;
}

function countedItems(state: State, count: number): Item[] {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBe(count);
	return items;
}

function itemForEvent(state: State, event: string): Record<string, unknown> {
	const found = outputItems(state).filter((item) => item.json.event === event);
	expect(found.length, `items whose event is ${event}`).toBe(1);
	return (found[0] as Item).json;
}

function expectField(json: Record<string, unknown>, name: string, expected: unknown, what: string): void {
	expect(Object.prototype.hasOwnProperty.call(json, name), `${what} has no field ${name}`).toBe(true);
	expect(json[name], `${name} of ${what}`).toStrictEqual(expected);
}

function sourceOf(json: Record<string, unknown>, what: string): Record<string, unknown> {
	const source = json.source;
	expect(
		source !== null && typeof source === 'object' && !Array.isArray(source),
		`source of ${what} is not an object`,
	).toBe(true);
	return source as Record<string, unknown>;
}

// Given: described answers

Given(
	new RegExp(`${described}"([a-z_.]+)" set to "([^"]*)"$`),
	(state: State, file: string, path: string, text: string) => {
		describedAnswer(state, file, path, text);
	},
);

Given(
	new RegExp(`${described}"([a-z_.]+)" replaced by (\\{.*\\})$`),
	(state: State, file: string, path: string, value: string) => {
		describedAnswer(state, file, path, JSON.parse(value) as unknown);
	},
);

// Then: time and timeUtc

Then(
	/^the "([a-z_]+)" item holds time "([^"]*)" unchanged$/,
	(state: State, event: string, time: string) => {
		const json = itemForEvent(state, event);
		expectField(json, 'time', time, `the ${event} item`);
		roa19Of(state).event = event;
	},
	1,
);

Then(
	/^it holds timeUtc "([^"]*)"$/,
	(state: State, timeUtc: string) => {
		const event = roa19Of(state).event;
		expect(event, 'no item was named before').toBeDefined();
		expectField(itemForEvent(state, event as string), 'timeUtc', timeUtc, `the ${String(event)} item`);
	},
	1,
);

Then(
	/^the "([a-z_]+)" item holds time "([^"]*)" and timeUtc "([^"]*)"$/,
	(state: State, event: string, time: string, timeUtc: string) => {
		const json = itemForEvent(state, event);
		expectField(json, 'time', time, `the ${event} item`);
		expectField(json, 'timeUtc', timeUtc, `the ${event} item`);
		roa19Of(state).event = event;
	},
	1,
);

Then('the items hold, in order:', (state: State, table: DataTable) => {
	const [header, ...body] = table.raw().map((row) => row.map((cell) => String(cell).trim()));
	expect(header, 'the table has no header').toBeDefined();
	const items = countedItems(state, body.length);
	body.forEach((row, index) => {
		const json = (items[index] as Item).json;
		(header as string[]).forEach((name, column) => {
			expectField(json, name, row[column] ?? '', `item ${index + 1}`);
		});
	});
});

// Then: moonphase

Then(
	new RegExp(`^each of the (\\d+) items holds moonphase ${number} as a number$`),
	(state: State, count: string, degrees: string) => {
		countedItems(state, Number(count)).forEach((item, index) => {
			expect(typeof item.json.moonphase, `type of moonphase of item ${index + 1}`).toBe('number');
			expectField(item.json, 'moonphase', Number(degrees), `item ${index + 1}`);
		});
	},
);

// Then: the derived field in source

Then(/^each of the (\d+) items holds timeUtc$/, (state: State, count: string) => {
	countedItems(state, Number(count)).forEach((item, index) => {
		expect(Object.prototype.hasOwnProperty.call(item.json, 'timeUtc'), `item ${index + 1} has no timeUtc`).toBe(
			true,
		);
		expect(typeof item.json.timeUtc, `type of timeUtc of item ${index + 1}`).toBe('string');
	});
});

Then(/^each item's source\.derived is exactly (\[.*\])$/, (state: State, list: string) => {
	const expected = JSON.parse(list) as unknown;
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => {
		expectField(sourceOf(item.json, `item ${index + 1}`), 'derived', expected, `source of item ${index + 1}`);
	});
});

Then(/^each item's source\.derivedNote is exactly "([^"]*)"$/, (state: State, note: string) => {
	expect(note, 'the note of the scenario').toBe(derivedNote);
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => {
		expectField(sourceOf(item.json, `item ${index + 1}`), 'derivedNote', note, `source of item ${index + 1}`);
	});
});
