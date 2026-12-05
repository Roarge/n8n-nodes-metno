// Step definitions for test/acceptance/ROA-18/sun-moon.feature (R-SM-01, R-SM-03, R-SM-04).
// See README.md in this directory for what the tests rely on.
//
// The node is set up and run by the step "the node runs for one input item" of
// test/acceptance/ROA-11/forecast.steps.mts, which keeps its state in state.roa11. The steps below
// fill that state before the run and read it afterwards. The ROA-11 runner sets Resource,
// Operation, Output, Latitude and Longitude. Date and Offset are set here on the parameters of
// the item, right after the runner has set the others. The step "no request is sent" is the one
// of test/acceptance/ROA-7, which reads state.roa7. Nothing here reaches the network.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { Given, Then, type DataTable } from 'quickpickle';
import { expect } from 'vitest';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const fixture = '(test\\/fixtures\\/[^ ]+\\.json)';
const described = `^MET answers with status 200, content type application\\/json and the body of ${fixture} with `;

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

interface Roa18 {
	// The table of "the items hold, in this order".
	table?: string[][];
}

interface State {
	roa11?: Roa11;
	roa8?: { sent?: unknown[] };
	roa7?: { sent: unknown[]; attempted: boolean };
	roa18?: Roa18;
}

type Item = { json: Record<string, unknown> };

function roa11Of(state: State): Roa11 {
	if (state.roa11 === undefined) {
		const roa11: Roa11 = { common: {}, items: [{}], answers: new Map(), sent: [], ran: false };
		state.roa11 = roa11;
		state.roa8 = { sent: roa11.sent };
		// Read by the step "no request is sent" of test/acceptance/ROA-7. Something was attempted
		// once the node has run.
		const roa7 = { sent: roa11.sent } as { sent: unknown[]; attempted: boolean };
		Object.defineProperty(roa7, 'attempted', { get: () => roa11.ran, enumerable: true });
		state.roa7 = roa7;
	}
	return state.roa11;
}

function roa18Of(state: State): Roa18 {
	state.roa18 ??= {};
	return state.roa18;
}

// The one input item with Latitude and Longitude, set by the ROA-11 runner, and the text
// parameters given by display name, set here after the runner has set the others. A parameter
// given as the empty text is set to the empty text.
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

// Answers

function readFixture(file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(repoFile(file), 'utf8')) as Record<string, unknown>;
}

function recordedAnswer(file: string): Answer {
	const meta = JSON.parse(readFileSync(repoFile(file.replace(/\.json$/, '.meta.json')), 'utf8')) as {
		response: { status: number; headers: Record<string, string> };
	};
	const plain = readFileSync(repoFile(file));
	const headers = { ...meta.response.headers };
	const body = headers['content-encoding'] === 'gzip' ? gzipSync(plain) : plain;
	headers['content-length'] = String(body.length);
	return { statusCode: meta.response.status, headers, body };
}

// The scenarios with an answer from MET give no parameters for the item. The node asks for what
// was recorded: Latitude, Longitude, Date and Offset come from the query of the request in the
// .meta.json file of the recording, or of the recording a described body is made from. Offset
// is the empty text when that query has none.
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

function jsonAnswer(body: unknown): Answer {
	const text = Buffer.from(JSON.stringify(body), 'utf8');
	return {
		statusCode: 200,
		headers: { 'content-type': 'application/json', 'content-length': String(text.length) },
		body: text,
	};
}

function propertiesOf(body: Record<string, unknown>): Record<string, unknown> {
	const properties = body.properties;
	expect(properties !== null && typeof properties === 'object', 'the fixture has no properties').toBe(true);
	return properties as Record<string, unknown>;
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
			expect(json !== null && typeof json === 'object', 'an output item has no json object').toBe(true);
			items.push(item as Item);
		}
	}
	return items;
}

function itemForEvent(state: State, event: string): Record<string, unknown> {
	const found = outputItems(state).filter((item) => item.json.event === event);
	expect(found.length, `items whose event is ${event}`).toBe(1);
	return (found[0] as Item).json;
}

function quotedList(list: string): string[] {
	const names = [...list.matchAll(/"([^"]*)"/g)].map((match) => match[1] as string);
	expect(names.length, `no quoted values in ${list}`).toBeGreaterThan(0);
	return names;
}

// A cell or a value as written: true and false are booleans, null is null, a decimal number is a
// number, anything else is text.
function valueOf(text: string): unknown {
	if (text === 'null') {
		return null;
	}
	if (text === 'true' || text === 'false') {
		return text === 'true';
	}
	if (/^-?[0-9]+(?:\.[0-9]+)?$/.test(text)) {
		return Number(text);
	}
	return text;
}

function expectField(json: Record<string, unknown>, name: string, expected: unknown, what: string): void {
	expect(Object.prototype.hasOwnProperty.call(json, name), `${what} has no field ${name}`).toBe(true);
	expect(json[name], `${name} of ${what}`).toStrictEqual(expected);
}

// Reads a list such as: body "Sun", latitude 60.3913, and time, timeUtc and azimuth each present
// with the value null. Fields followed by a value must hold that value. Bare names are only
// allowed with the ending "each present with the value null" and must hold null.
function checkHolds(json: Record<string, unknown>, list: string, what: string): void {
	const ending = ' each present with the value null';
	const nulls = list.endsWith(ending);
	const body = nulls ? list.slice(0, -ending.length) : list;
	const parts = body.split(/, and |, | and /);
	let checked = 0;
	for (const part of parts) {
		const text = /^([A-Za-z_]+) "([^"]*)"$/.exec(part);
		const numeric = new RegExp(`^([A-Za-z_]+) ${number}$`).exec(part);
		const bare = /^([A-Za-z_]+)$/.exec(part);
		if (text !== null) {
			expectField(json, text[1] as string, text[2], what);
		} else if (numeric !== null) {
			expectField(json, numeric[1] as string, Number(numeric[2]), what);
		} else if (bare !== null && nulls) {
			expectField(json, bare[1] as string, null, what);
		} else {
			throw new Error(`The steps cannot read "${part}"`);
		}
		checked += 1;
	}
	expect(checked, 'fields checked').toBeGreaterThan(0);
}

function tableOf(state: State): string[][] {
	const table = roa18Of(state).table;
	expect(table, 'no table of items was given before').toBeDefined();
	return table as string[][];
}

// Given: the node and its parameters

Given(
	/^the Sun and Moon resource with operation (Get Sun Events|Get Moon Events)( and Output Simplified)?$/,
	(state: State, operation: string, simplified: string | undefined) => {
		const roa11 = roa11Of(state);
		roa11.common.Resource = 'Sun and Moon';
		roa11.common.Operation = operation;
		if (typeof simplified === 'string' && simplified !== '') {
			roa11.common.Output = 'Simplified';
		}
	},
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number}, Date "([^"]*)" and Offset "([^"]*)"$`),
	(state: State, latitude: string, longitude: string, date: string, offset: string) => {
		setItem(state, latitude, longitude, [
			['Date', date],
			['Offset', offset],
		]);
	},
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number}, Date "([^"]*)" and Offset empty$`),
	(state: State, latitude: string, longitude: string, date: string) => {
		setItem(state, latitude, longitude, [
			['Date', date],
			['Offset', ''],
		]);
	},
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number}, Date empty and Offset empty$`),
	(state: State, latitude: string, longitude: string) => {
		setItem(state, latitude, longitude, [
			['Date', ''],
			['Offset', ''],
		]);
	},
);

Given(
	new RegExp(`^Latitude ${number}, Longitude ${number} and Date "([^"]*)"$`),
	(state: State, latitude: string, longitude: string, date: string) => {
		setItem(state, latitude, longitude, [['Date', date]]);
	},
);

// Given: the answers

Given(
	new RegExp(`^MET answers with the recorded response ${fixture} \\(status (\\d{3})\\)$`),
	(state: State, file: string, status: string) => {
		const answer = recordedAnswer(file);
		expect(answer.statusCode, `the status recorded for ${file}`).toBe(Number(status));
		setItemFromRecording(state, file);
		roa11Of(state).defaultAnswer = answer;
	},
);

Given(
	new RegExp(`${described}the keys of "properties" rewritten in the order ([a-z_, ]+) and the values unchanged$`),
	(state: State, file: string, order: string) => {
		const body = readFixture(file);
		const properties = propertiesOf(body);
		const keys = order.split(', ');
		expect([...keys].sort(), 'the keys named are the keys of properties').toEqual(Object.keys(properties).sort());
		const rewritten: Record<string, unknown> = {};
		for (const key of keys) {
			rewritten[key] = properties[key];
		}
		setItemFromRecording(state, file);
		roa11Of(state).defaultAnswer = jsonAnswer({ ...body, properties: rewritten });
	},
);

Given(
	new RegExp(`${described}the "([a-z_]+)" and "([a-z_]+)" keys removed from "properties"$`),
	(state: State, file: string, first: string, second: string) => {
		const body = readFixture(file);
		const properties = { ...propertiesOf(body) };
		for (const key of [first, second]) {
			expect(properties, `the fixture has no ${key}`).toHaveProperty(key);
			delete properties[key];
		}
		setItemFromRecording(state, file);
		roa11Of(state).defaultAnswer = jsonAnswer({ ...body, properties });
	},
);

Given(
	new RegExp(`${described}the "([a-z_]+)" key removed from "properties" and "([a-z_]+)" replaced by (\\{.*\\})$`),
	(state: State, file: string, removed: string, replaced: string, value: string) => {
		const body = readFixture(file);
		const properties = { ...propertiesOf(body) };
		expect(properties, `the fixture has no ${removed}`).toHaveProperty(removed);
		expect(properties, `the fixture has no ${replaced}`).toHaveProperty(replaced);
		delete properties[removed];
		properties[replaced] = JSON.parse(value) as unknown;
		setItemFromRecording(state, file);
		roa11Of(state).defaultAnswer = jsonAnswer({ ...body, properties });
	},
);

// Then: the request

Then(/^it sends one GET request to "(https:\/\/[^"]+)"$/, (state: State, address: string) => {
	const options = onlyRequest(roa11Of(state));
	expect(options.method === undefined ? 'GET' : options.method, 'method').toBe('GET');
	expect(requestUrl(options).split('?')[0], 'address without the query').toBe(address);
});

Then(/^the query holds exactly (.+)$/, (state: State, list: string) => {
	const expected = list.split(/, | and /).map((pair) => pair.trim());
	const url = requestUrl(onlyRequest(roa11Of(state)));
	const index = url.indexOf('?');
	const query = index < 0 ? '' : (url.slice(index + 1).split('#')[0] ?? '');
	const pairs = query === '' ? [] : query.split('&');
	expect([...pairs].sort(), 'query parameters, in any order').toEqual([...expected].sort());
});

// Then: a refused input

Then('the item fails with an input error', (state: State) => {
	const roa11 = roa11Of(state);
	expect(roa11.ran, 'the node has not run').toBe(true);
	expect(roa11.failure, 'the node did not fail').toBeDefined();
	expect(roa11.failure, 'the error is not an input error').toBeInstanceOf(NodeOperationError);
	expect(roa11.failure, 'the error is an API error').not.toBeInstanceOf(NodeApiError);
});

// Then: the items

Then(/^it outputs (\d+) items$/, (state: State, count: string) => {
	expect(outputItems(state).length, 'number of output items').toBe(Number(count));
});

Then(
	/^it outputs (\d+) items whose event values are, in order, (.+)$/,
	(state: State, count: string, list: string) => {
		const events = outputItems(state).map((item) => item.json.event);
		expect(events.length, 'number of output items').toBe(Number(count));
		expect(events, 'event of each item, in order').toStrictEqual(quotedList(list));
	},
);

Then(/^every item holds (.+)$/, (state: State, list: string) => {
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBeGreaterThan(0);
	items.forEach((item, index) => checkHolds(item.json, list, `item ${index + 1}`));
});

Then('the items hold, in this order:', (state: State, table: DataTable) => {
	const rows = table.raw().map((row) => row.map((cell) => String(cell).trim()));
	const [header, ...body] = rows;
	expect(header, 'the table has no header').toBeDefined();
	roa18Of(state).table = rows;
	const items = outputItems(state);
	expect(items.length, 'number of output items').toBe(body.length);
	body.forEach((row, index) => {
		const json = (items[index] as Item).json;
		(header as string[]).forEach((name, column) => {
			const cell = row[column] ?? '';
			if (cell !== '') {
				expectField(json, name, valueOf(cell), `item ${index + 1}`);
			}
		});
	});
});

Then('a blank cell means the item has no field of that name', (state: State) => {
	const [header, ...body] = tableOf(state);
	const items = outputItems(state);
	body.forEach((row, index) => {
		const json = (items[index] as Item | undefined)?.json;
		expect(json, `item ${index + 1}`).toBeDefined();
		(header as string[]).forEach((name, column) => {
			if ((row[column] ?? '') === '') {
				expect(
					Object.prototype.hasOwnProperty.call(json, name),
					`item ${index + 1} has a field ${name}`,
				).toBe(false);
			}
		});
	});
});

Then('"null" means the field is present with the value null', (state: State) => {
	const [header, ...body] = tableOf(state);
	const items = outputItems(state);
	body.forEach((row, index) => {
		const json = (items[index] as Item | undefined)?.json as Record<string, unknown>;
		expect(json, `item ${index + 1}`).toBeDefined();
		(header as string[]).forEach((name, column) => {
			if (row[column] === 'null') {
				expectField(json, name, null, `item ${index + 1}`);
			}
		});
	});
});

Then('a blank cell is not checked by this scenario', (state: State) => {
	tableOf(state);
});

Then(/^the "([a-z_]+)" item holds (.+)$/, (state: State, event: string, list: string) => {
	checkHolds(itemForEvent(state, event), list, `the ${event} item`);
});
