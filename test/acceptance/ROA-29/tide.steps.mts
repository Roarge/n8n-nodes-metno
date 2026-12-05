// Step definitions for test/acceptance/ROA-29/tide.feature (R-TD-01 to R-TD-05, and R-ER-09 for
// Tide). See README.md in this directory for what the tests rely on.
//
// The node is set up and run by the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, which keeps its state in state.roa11. The ROA-11
// runner sets Resource, Operation and Output. Harbour is set here on the parameters of the item,
// right after the runner has set the others, the way ROA-18 sets Date and Offset. Steps defined
// elsewhere and used here: "it sends one GET request to ..." and "the query holds exactly ..."
// (ROA-18), "the item fails with an API error" and "the message is ..." (ROA-21),
// "the failure cause is "..."" and "no items are output" (ROA-23). Nothing here reaches the
// network.
//
// The three "every item holds ..." steps also match the general step of ROA-18, which reads no
// such texts. They are defined here with priority 1 and match only this feature's texts.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const tideFixture = '(test\\/fixtures\\/tidalwater\\/[^ ]+\\.txt)';
const describedStart = '^MET answers with status 200, content type text\\/plain and ';

// The content type of a described answer.
const describedContentType = 'text/plain;charset=UTF-8';

// The numeric fields of a simplified Tide item, in the order of the columns after the time.
const numericFields = [
	'surge',
	'tide',
	'total',
	'surgePercentile0',
	'surgePercentile25',
	'surgePercentile50',
	'surgePercentile75',
	'surgePercentile100',
];

const headingTokens = ['AAR', 'MND', 'DAG', 'TIM', 'MIN', 'SURGE', 'TIDE', 'TOTAL', '0p', '25p', '50p', '75p', '100p'];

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

// The parameters of one item as the ROA-11 runner holds them (class ItemParameters there).
interface ItemParameters {
	shownByDisplayName(displayName: string): { name?: unknown };
	set(name: string, value: unknown): void;
}

interface Roa29 {
	// The item found by "the item with time ... holds ...".
	found?: Record<string, unknown>;
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa7?: { sent: unknown[]; attempted: boolean };
	roa29?: Roa29;
}

type Item = { json: Record<string, unknown> };

interface ThrownError {
	message?: unknown;
	description?: unknown;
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

function roa29Of(state: State): Roa29 {
	state.roa29 ??= {};
	return state.roa29;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object: Record<string, unknown>, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}

// Parameters

// The one input item. Harbour is set here, by display name and as the text typed, after the
// ROA-11 runner has set Resource, Operation and Output.
function setHarbour(state: State, harbour: string): void {
	const items: Array<Record<string, string | number>> = [{}];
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
					parameters.set(String(parameters.shownByDisplayName('Harbour').name), harbour);
				}
				return result;
			}) as T[];
		},
	});
	roa11Of(state).items = items;
}

// Answers

interface FixtureMeta {
	request: { path: string };
	response: { status: number; headers: Record<string, string> };
}

function metaOf(file: string): FixtureMeta {
	return JSON.parse(readFileSync(repoFile(file.replace(/\.txt$/, '.meta.json')), 'utf8')) as FixtureMeta;
}

// A recording with the status and headers of its .meta.json. The tidalwater bodies are plain.
function recordedAnswer(file: string, status: string): Answer {
	const meta = metaOf(file);
	expect(meta.response.status, `the status recorded for ${file}`).toBe(Number(status));
	const headers = { ...meta.response.headers };
	expect(headers['content-encoding'], `the content encoding recorded for ${file}`).toBeUndefined();
	const body = readFileSync(repoFile(file));
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

function textAnswer(text: string): Answer {
	const body = Buffer.from(text, 'utf8');
	return {
		statusCode: 200,
		headers: { 'content-type': describedContentType, 'content-length': String(body.length) },
		body,
	};
}

// The lines of a recorded body, split on line feeds. The recorded body ends with a line feed, so
// the last entry is the empty text after it.
function fixtureLines(file: string): string[] {
	return readFileSync(repoFile(file), 'utf8').split('\n');
}

function tokensOf(line: string): string[] {
	const trimmed = line.trim();
	return trimmed === '' ? [] : trimmed.split(/\s+/);
}

function isDataRow(line: string): boolean {
	const tokens = tokensOf(line);
	return tokens.length === 13 && tokens.every((token) => /^-?[0-9]+(?:\.[0-9]+)?$/.test(token));
}

// Line n of the body, counted from 1.
function lineOf(lines: string[], n: number): string {
	expect(lines.length, `the body has a line ${n}`).toBeGreaterThanOrEqual(n);
	return lines[n - 1] as string;
}

function expectHeadingLine(line: string): void {
	expect(tokensOf(line), 'the column heading line of the recording').toEqual(headingTokens);
}

// The body MET answered with in this scenario, as text.
function answeredText(roa11: Roa11): string {
	const answer = roa11.defaultAnswer;
	expect(answer, 'MET has been given no answer').toBeDefined();
	return (answer as Answer).body.toString('utf8');
}

function pad(token: string): string {
	return token.padStart(2, '0');
}

function timeOfRow(line: string): string {
	const [year, month, day, hour, minute] = tokensOf(line);
	return `${year}-${pad(month as string)}-${pad(day as string)}T${pad(hour as string)}:${pad(minute as string)}:00Z`;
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

function someItems(state: State): Item[] {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	return items;
}

function expectField(json: Record<string, unknown>, name: string, expected: unknown, what: string): void {
	expect(has(json, name), `${what} has no field ${name}`).toBe(true);
	expect(json[name], `${name} of ${what}`).toStrictEqual(expected);
}

function quotedList(list: string): string[] {
	const names = [...list.matchAll(/"([^"]*)"/g)].map((match) => match[1] as string);
	expect(names.length, `no quoted values in ${list}`).toBeGreaterThan(0);
	return names;
}

function descriptionOf(roa11: Roa11): string {
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	const description = (roa11.failure as ThrownError).description;
	expect(typeof description, 'the error has a description').toBe('string');
	return description as string;
}

// The harbour names the second line of the 400 body lists after "possible values are".
function listedHarbours(roa11: Roa11): string[] {
	const second = lineOf(answeredText(roa11).split('\n'), 2);
	const marker = 'possible values are';
	const index = second.indexOf(marker);
	expect(index, `the second line of the body names the ${marker}`).toBeGreaterThanOrEqual(0);
	return second
		.slice(index + marker.length)
		.split('|')
		.map((name) => name.trim());
}

// Given: the node and its parameters

Given('the Tide resource with operation Get', (state: State) => {
	roa11Of(state).common = { Resource: 'Tide', Operation: 'Get' };
});

Given(/^Harbour "([^"]*)"$/, (state: State, harbour: string) => {
	setHarbour(state, harbour);
});

Given(/^the Tide resource with operation Get and Harbour "([^"]*)"$/, (state: State, harbour: string) => {
	roa11Of(state).common = { Resource: 'Tide', Operation: 'Get' };
	setHarbour(state, harbour);
});

Given(
	/^the Tide resource with operation Get, Harbour "([^"]*)" and Output (Simplified|Raw)$/,
	(state: State, harbour: string, output: string) => {
		roa11Of(state).common = { Resource: 'Tide', Operation: 'Get', Output: output };
		setHarbour(state, harbour);
	},
);

// Given: the recorded answers

Given(
	new RegExp(`^MET answers with the recorded response ${tideFixture} \\(status (\\d{3}), X-ErrorClass "([A-Za-z]+)"\\)$`),
	(state: State, file: string, status: string, errorClass: string) => {
		const answer = recordedAnswer(file, status);
		expect(answer.headers['x-errorclass'], `the X-ErrorClass recorded for ${file}`).toBe(errorClass);
		roa11Of(state).defaultAnswer = answer;
	},
);

Given(
	new RegExp(
		`^MET answers with the recorded response ${tideFixture} \\(status (\\d{3}), content type text\\/plain, no content encoding\\)$`,
	),
	(state: State, file: string, status: string) => {
		const answer = recordedAnswer(file, status);
		expect(answer.headers['content-type'], `the content type recorded for ${file}`).toMatch(/^text\/plain(;|$)/);
		roa11Of(state).defaultAnswer = answer;
	},
);

Given(
	new RegExp(`^MET answers with the recorded response ${tideFixture} \\(status (\\d{3})\\)$`),
	(state: State, file: string, status: string) => {
		roa11Of(state).defaultAnswer = recordedAnswer(file, status);
	},
);

// Given: the described answers (criteria 5, 7 and 8)

Given(
	new RegExp(`${describedStart}a body made of lines 1 to (\\d+) of ${tideFixture} followed by the line "([^"]*)"$`),
	(state: State, last: string, file: string, line: string) => {
		const lines = fixtureLines(file).slice(0, Number(last));
		expect(lines.length, `lines taken from ${file}`).toBe(Number(last));
		// The body ends inside a row, without a line feed after the cut-off line.
		roa11Of(state).defaultAnswer = textAnswer([...lines, line].join('\n'));
	},
);

Given(
	new RegExp(`${describedStart}a body made of lines 1 to (\\d+) of ${tideFixture}$`),
	(state: State, last: string, file: string) => {
		const lines = fixtureLines(file).slice(0, Number(last));
		expect(lines.length, `lines taken from ${file}`).toBe(Number(last));
		expectHeadingLine(lines[lines.length - 1] as string);
		expect(lines.filter(isDataRow).length, 'data rows in the body').toBe(0);
		roa11Of(state).defaultAnswer = textAnswer(lines.map((line) => `${line}\n`).join(''));
	},
);

// The changed bodies keep all lines, and so all 721 data rows, of the recording.
function changedAnswer(state: State, file: string, lines: string[]): void {
	expect(lines.filter(isDataRow).length, 'data rows left in the changed body').toBe(721);
	expect(
		lines.some((line) => JSON.stringify(tokensOf(line)) === JSON.stringify(headingTokens)),
		'the changed body still has the column heading line',
	).toBe(false);
	roa11Of(state).defaultAnswer = textAnswer(lines.join('\n'));
}

Given(
	new RegExp(`${describedStart}the body of ${tideFixture} with line (\\d+), the column heading line, removed$`),
	(state: State, file: string, n: string) => {
		const lines = fixtureLines(file);
		expectHeadingLine(lineOf(lines, Number(n)));
		lines.splice(Number(n) - 1, 1);
		changedAnswer(state, file, lines);
	},
);

Given(
	new RegExp(`${describedStart}the body of ${tideFixture} with "([^"]+)" in line (\\d+) replaced by "([^"]+)"$`),
	(state: State, file: string, from: string, n: string, to: string) => {
		const lines = fixtureLines(file);
		const line = lineOf(lines, Number(n));
		expectHeadingLine(line);
		expect(line.split(from).length, `occurrences of ${from} in line ${n}`).toBe(2);
		lines[Number(n) - 1] = line.replace(from, to);
		changedAnswer(state, file, lines);
	},
);

Given(
	new RegExp(`${describedStart}the body of ${tideFixture} with "([^"]+)" removed from line (\\d+)$`),
	(state: State, file: string, removed: string, n: string) => {
		const lines = fixtureLines(file);
		const line = lineOf(lines, Number(n));
		expectHeadingLine(line);
		expect(line.split(removed).length, `occurrences of ${removed} in line ${n}`).toBe(2);
		lines[Number(n) - 1] = line.replace(removed, '');
		changedAnswer(state, file, lines);
	},
);

// Then: the 400 answer (criterion 2)

Then(
	/^the error description contains each of the (\d+) harbour names that the second line of the body lists after "possible values are", from "([^"]+)" to "([^"]+)"$/,
	(state: State, count: string, first: string, last: string) => {
		const roa11 = roa11Of(state);
		const names = listedHarbours(roa11);
		expect(names.length, 'harbour names listed by MET').toBe(Number(count));
		expect(names[0], 'the first harbour listed').toBe(first);
		expect(names[names.length - 1], 'the last harbour listed').toBe(last);
		const description = descriptionOf(roa11);
		for (const name of names) {
			expect(description, `the description names the harbour ${name}`).toContain(name);
		}
	},
);

Then(/^among them (.+) appear in UTF-8 as MET sent them$/, (state: State, list: string) => {
	const roa11 = roa11Of(state);
	const names = listedHarbours(roa11);
	const description = descriptionOf(roa11);
	for (const name of quotedList(list)) {
		expect(names, `MET lists the harbour ${name}`).toContain(name);
		expect(description, `the description names the harbour ${name}`).toContain(name);
		// The same bytes read as Latin-1, as a body decoded with the wrong character set reads.
		const misread = Buffer.from(name, 'utf8').toString('latin1');
		expect(description, `the description holds ${name} misread as ${misread}`).not.toContain(misread);
	}
});

// Then: the items (criteria 3, 4 and 5)

Then(/^it outputs (\d+) items, one per data row, in the order of the body$/, (state: State, count: string) => {
	const items = outputItems(state);
	const lines = answeredText(roa11Of(state)).split('\n');
	const heading = lines.findIndex((line) => JSON.stringify(tokensOf(line)) === JSON.stringify(headingTokens));
	expect(heading, 'the body has a column heading line').toBeGreaterThanOrEqual(0);
	const rows = lines.slice(heading + 1).filter((line) => line.trim() !== '');
	rows.forEach((line, index) => {
		expect(isDataRow(line), `line ${heading + 2 + index} of the body is a data row`).toBe(true);
	});
	expect(rows.length, 'data rows in the body').toBe(Number(count));
	expect(items.length, 'number of output items').toBe(Number(count));
	items.forEach((item, index) => {
		expectField(item.json, 'time', timeOfRow(rows[index] as string), `item ${index + 1}`);
	});
});

Then('the items hold, among others:', (state: State, table: DataTable) => {
	const items = outputItems(state);
	const [header, ...body] = table.raw().map((row) => row.map((cell) => String(cell).trim()));
	expect(header, 'table header').toEqual(['item', 'time', ...numericFields]);
	expect(body.length, 'table rows').toBeGreaterThan(0);
	for (const row of body) {
		const n = Number(row[0]);
		const item = items[n - 1];
		expect(item, `item ${n}`).toBeDefined();
		const json = (item as Item).json;
		expectField(json, 'time', row[1], `item ${n}`);
		numericFields.forEach((field, index) => {
			expectField(json, field, Number(row[index + 2]), `item ${n}`);
		});
	}
});

Then('every value in the numeric columns is a number, not a string', (state: State) => {
	someItems(state).forEach((item, index) => {
		for (const field of numericFields) {
			expect(has(item.json, field), `item ${index + 1} has no field ${field}`).toBe(true);
			const value = item.json[field];
			expect(typeof value, `${field} of item ${index + 1}`).toBe('number');
			expect(Number.isFinite(value), `${field} of item ${index + 1} is a finite number`).toBe(true);
		}
	});
});

Then(
	new RegExp(`^the item with time "([^"]*)" holds surge ${number}, tide ${number} and total ${number}$`),
	(state: State, time: string, surge: string, tide: string, total: string) => {
		const found = outputItems(state).filter((item) => item.json.time === time);
		expect(found.length, `items whose time is ${time}`).toBe(1);
		const json = (found[0] as Item).json;
		expectField(json, 'surge', Number(surge), `the item at ${time}`);
		expectField(json, 'tide', Number(tide), `the item at ${time}`);
		expectField(json, 'total', Number(total), `the item at ${time}`);
		roa29Of(state).found = json;
	},
);

Then('its total is positive zero, not negative zero', (state: State) => {
	const json = roa29Of(state).found;
	expect(json, 'no item was found before').toBeDefined();
	const total = (json as Record<string, unknown>).total;
	expect(Object.is(total, 0), `total is ${Object.is(total, -0) ? '-0' : String(total)}, not 0`).toBe(true);
});

Then(
	/^it outputs (\d+) items, with time "([^"]*)" and "([^"]*)"$/,
	(state: State, count: string, first: string, second: string) => {
		const items = outputItems(state);
		expect(Number(count), 'times given').toBe(2);
		expect(
			items.map((item) => item.json.time),
			'time of each item, in order',
		).toStrictEqual([first, second]);
	},
);

// Then: the heading values (criterion 6)

Then(
	/^every item holds harbour "([^"]*)", taken from the line after the "=====" line and trimmed$/,
	(state: State, harbour: string) => {
		const lines = answeredText(roa11Of(state)).split('\n');
		const rule = lines.findIndex((line) => line.trim().startsWith('====='));
		expect(rule, 'the body has a ===== line').toBeGreaterThanOrEqual(0);
		expect(lines[rule + 1]?.trim(), 'the line after the ===== line, trimmed').toBe(harbour);
		someItems(state).forEach((item, index) => expectField(item.json, 'harbour', harbour, `item ${index + 1}`));
	},
	1,
);

Then(
	/^every item holds lastUpdated "([^"]*)", taken from the line "([^"]*)"$/,
	(state: State, lastUpdated: string, line: string) => {
		const lines = answeredText(roa11Of(state)).split('\n');
		expect(lines, 'the body holds the line given').toContain(line);
		someItems(state).forEach((item, index) =>
			expectField(item.json, 'lastUpdated', lastUpdated, `item ${index + 1}`),
		);
	},
	1,
);

Then(
	/^every item holds units (\{.*\})$/,
	(state: State, units: string) => {
		const expected = JSON.parse(units) as unknown;
		someItems(state).forEach((item, index) => expectField(item.json, 'units', expected, `item ${index + 1}`));
	},
	1,
);
