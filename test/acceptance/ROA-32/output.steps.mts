// Step definitions for test/acceptance/ROA-32/output.feature (R-OUT-01, R-OUT-03, R-OUT-10,
// R-OUT-12, R-ER-11, and the Selected Fields part of R-SM-03 and R-OC-02). See README.md in this
// directory. Every step of the feature is defined here, so a definition of the same text in a
// shared directory does not run for these scenarios. The node is run by harness.mts. Nothing here
// reaches the network.

import { Given, Then, When, type DataTable } from 'quickpickle';
import { expect } from 'vitest';
import {
	answerFromText,
	comparable,
	describedAnswer,
	inputError,
	isObject,
	itemJson,
	outputItems,
	outputParameter,
	pairedIndex,
	parsedRecording,
	parseInput,
	recordedAnswer,
	runNode,
	withRecordedHeaders,
	type Answer,
	type Item,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa32 {
	resource: string;
	operation: string;
	output: string;
	fields?: string[];
	continueOnFail: boolean;
	/** The settings of the one input item, when the scenario gives a single item. */
	settings: Setting[];
	/** The settings of each input item, when the scenario gives several. */
	items?: Setting[][];
	/** The body MET answered with, parsed, where a step needs it afterwards. */
	answeredBody?: unknown;
	parameter?: { names: unknown[]; defaultName: unknown };
	result?: RunResult;
}

interface State {
	roa32?: Roa32;
}

// The Fields the issue gives for scenarios that set Output Selected Fields without naming Fields.
const fieldsByResource: Record<string, string[]> = {
	Forecast: ['air_temperature'],
	'Weather Alert': ['area'],
	'Ocean Forecast': ['sea_water_temperature'],
};

function roa32Of(state: State): Roa32 {
	state.roa32 ??= {
		resource: '',
		operation: '',
		output: 'Simplified',
		continueOnFail: false,
		settings: [],
	};
	return state.roa32;
}

function resultOf(state: State): RunResult {
	const result = roa32Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(state: State, answers: Answer[]): Promise<void> {
	const roa32 = roa32Of(state);
	let fields = roa32.fields;
	if (roa32.output === 'Selected Fields' && fields === undefined) {
		fields = fieldsByResource[roa32.resource];
		expect(fields, `the Fields the issue gives for ${roa32.resource}`).toBeDefined();
	}
	roa32.result = await runNode({
		resource: roa32.resource,
		operation: roa32.operation,
		output: roa32.output,
		fields: roa32.output === 'Selected Fields' ? fields : undefined,
		items: roa32.items ?? [roa32.settings],
		answers,
		continueOnFail: roa32.continueOnFail,
	});
}

function quotedIn(text: string): string[] {
	return [...text.matchAll(/"([^"]*)"/g)].map((match) => match[1] as string);
}

// Setup

Given(
	/^a MET Norway Weather node with Resource "([^"]+)"(?:,| and) Operation "([^"]+)"(.*)$/,
	(state: State, resource: string, operation: string, rest: string) => {
		const roa32 = roa32Of(state);
		roa32.resource = resource;
		roa32.operation = operation;
		const text = rest.replace(/^(?:,| and) /, '');
		if (text === '') {
			return;
		}
		for (const part of text.split(/, | and /)) {
			if (part === 'Continue On Fail set') {
				roa32.continueOnFail = true;
			} else if (part === 'no Offset') {
				// Offset is left at its default.
			} else {
				const [[name, value]] = parseInput(part) as [Setting];
				if (name === 'Output') {
					roa32.output = value as string;
				} else {
					roa32.settings.push([name, value]);
				}
			}
		}
		if (roa32.resource === 'Air Quality') {
			roa32.settings.unshift(['Location Type', 'Coordinates']);
		}
	},
);

Given(/^Output "([^"]+)" with Fields (.+)$/, (state: State, output: string, names: string) => {
	const roa32 = roa32Of(state);
	roa32.output = output;
	roa32.fields = quotedIn(names);
	expect(roa32.fields.length, 'Fields named').toBeGreaterThan(0);
});

// Criterion 1

When(/^its parameters are read$/, async (state: State) => {
	const roa32 = roa32Of(state);
	roa32.parameter = await outputParameter(roa32.resource, roa32.operation);
});

Then(
	/^it shows a parameter "Output" with exactly the options (.+)$/,
	(state: State, names: string) => {
		const parameter = roa32Of(state).parameter;
		expect(parameter, 'the parameters have not been read').toBeDefined();
		const shown = [...(parameter?.names ?? [])].map(String).sort();
		expect(shown, 'the options of Output').toStrictEqual(quotedIn(names).sort());
	},
);

Then(/^"([^"]+)" is the default$/, (state: State, name: string) => {
	const parameter = roa32Of(state).parameter;
	expect(parameter, 'the parameters have not been read').toBeDefined();
	expect(parameter?.defaultName, 'the option that is the default of Output').toBe(name);
});

// Running with one input item

When(
	/^the node runs and MET answers with the recorded response ([\w-]+)$/,
	async (state: State, name: string) => {
		roa32Of(state).answeredBody = parsedRecording(name);
		await run(state, [recordedAnswer(name)]);
	},
);

When(
	/^the node runs and MET answers with the recorded response ([\w-]+), whose features list is empty$/,
	async (state: State, name: string) => {
		const body = parsedRecording(name);
		expect((body as { features?: unknown }).features, `the features of ${name}`).toStrictEqual([]);
		roa32Of(state).answeredBody = body;
		await run(state, [recordedAnswer(name)]);
	},
);

When(/^the node runs and MET answers status 204 with no body$/, async (state: State) => {
	await run(state, [{ statusCode: 204, headers: {}, body: Buffer.alloc(0) }]);
});

When(
	/^the node runs and MET answers status 200, Content-Type "([^"]+)", Content-Length 0 and an empty body$/,
	async (state: State, contentType: string) => {
		await run(state, [describedAnswer(200, contentType, '')]);
	},
);

When(
	/^the node runs and MET answers 200 with the recorded headers of ([\w-]+) and the body of ([\w-]+)\.json with properties\.timeseries replaced by an empty list$/,
	async (state: State, headersOf: string, bodyOf: string) => {
		const body = parsedRecording(bodyOf) as { properties?: Record<string, unknown> };
		expect(isObject(body.properties), `${bodyOf} has properties`).toBe(true);
		(body.properties as Record<string, unknown>).timeseries = [];
		roa32Of(state).answeredBody = structuredClone(body);
		const answer = withRecordedHeaders(headersOf, Buffer.from(JSON.stringify(body), 'utf8'));
		expect(answer.statusCode, `the recorded status of ${headersOf}`).toBe(200);
		await run(state, [answer]);
	},
);

// Running with two input items

When(/^the node runs with two input items:$/, (state: State, table: DataTable) => {
	const rows = table.hashes();
	expect(rows.length, 'input items in the table').toBe(2);
	const names: Record<string, string> = { latitude: 'Latitude', longitude: 'Longitude', date: 'Date', offset: 'Offset' };
	roa32Of(state).items = rows.map((row) => {
		const settings: Setting[] = [];
		for (const [column, displayName] of Object.entries(names)) {
			const value = String(row[column] ?? '').trim();
			if (value !== '') {
				settings.push([displayName, value]);
			}
		}
		return settings;
	});
});

When(
	/^MET answers the first with the recorded response ([\w-]+) and the second with the recorded response ([\w-]+)$/,
	async (state: State, first: string, second: string) => {
		await run(state, [recordedAnswer(first), recordedAnswer(second)]);
	},
);

When(
	/^the node runs with two input items, the first with (.+?) and the second with (.+)$/,
	(state: State, failing: string, good: string) => {
		const roa32 = roa32Of(state);
		const extra: Setting[] = roa32.resource === 'Air Quality' ? [['Location Type', 'Coordinates']] : [];
		roa32.items = [
			[...extra, ...parseInput(failing)],
			[...extra, ...parseInput(good)],
		];
	},
);

When(
	/^MET answers the first request with (.+?) and the second with the recorded response ([\w-]+)$/,
	async (state: State, failing: string, good: string) => {
		await run(state, [answerFromText(failing), recordedAnswer(good)]);
	},
);

// Outcomes

Then(/^the node outputs no items$/, (state: State) => {
	expect(outputItems(resultOf(state)).length, 'number of output items').toBe(0);
});

Then(/^the execution does not fail$/, (state: State) => {
	const items = outputItems(resultOf(state));
	for (const [index, json] of itemJson(items).entries()) {
		expect('error' in json, `output item ${index + 1} is an error item`).toBe(false);
	}
});

function onlyItem(state: State): Record<string, unknown> {
	const items = outputItems(resultOf(state));
	expect(items.length, 'number of output items').toBe(1);
	const [json] = itemJson(items) as [Record<string, unknown>];
	expect('error' in json, 'the output item is an error item').toBe(false);
	return json;
}

Then(
	/^the node outputs one item whose data is (\{.*\}) and which has a source$/,
	(state: State, data: string) => {
		const json = onlyItem(state);
		expect(json.data, 'data of the item').toStrictEqual(JSON.parse(data));
		expect(isObject(json.source), 'the item has a source object').toBe(true);
	},
);

Then(/^the node outputs one item whose data is that body, unchanged$/, (state: State) => {
	const json = onlyItem(state);
	const body = roa32Of(state).answeredBody;
	expect(body, 'the body MET answered with').toBeDefined();
	expect(json.data, 'data of the item').toStrictEqual(body);
});

Then(
	/^the node outputs one item whose data has the same content as ([\w-]+)\.json$/,
	(state: State, name: string) => {
		const json = onlyItem(state);
		expect(json.data, 'data of the item').toStrictEqual(parsedRecording(name));
	},
);

Then(
	/^the item fails with an input error, failure cause "([^"]+)" and message "([^"]+)"$/,
	(state: State, cause: string, message: string) => {
		const error = inputError(resultOf(state));
		expect((error as unknown as { failure?: { cause?: unknown } }).failure?.cause, 'the failure cause').toBe(cause);
		expect(error.message, 'the message').toBe(message);
	},
);

Then(
	/^the node outputs (\d+) items, one per (time step|feature) in the file$/,
	(state: State, count: string, entry: string) => {
		const items = outputItems(resultOf(state));
		const body = roa32Of(state).answeredBody as { features?: unknown[]; properties?: { timeseries?: unknown[] } };
		const entries = entry === 'feature' ? body?.features : body?.properties?.timeseries;
		expect(entries?.length, `${entry}s in the file`).toBe(Number(count));
		expect(items.length, 'number of output items').toBe(Number(count));
	},
);

function values(text: string): Array<[string, unknown]> {
	return [...text.matchAll(/(\w+) (-?\d+(?:\.\d+)?|null|"[^"]*")/g)].map(
		(match) => [match[1] as string, JSON.parse(match[2] as string) as unknown],
	);
}

function expectKeys(json: Record<string, unknown>, keys: string[], label: string): void {
	expect(Object.keys(json).sort(), `the keys of ${label}`).toStrictEqual([...keys].sort());
	expect(isObject(json.source), `${label} has a source object`).toBe(true);
}

Then(
	/^the (first|last) item has exactly the keys (.+?), with (.+)$/,
	(state: State, which: string, keys: string, expected: string) => {
		const all = itemJson(outputItems(resultOf(state)));
		expect(all.length, 'number of output items').toBeGreaterThan(0);
		const json = (which === 'first' ? all[0] : all.at(-1)) as Record<string, unknown>;
		expectKeys(json, quotedIn(keys), `the ${which} item`);
		for (const [name, value] of values(expected)) {
			expect(json[name], `${name} of the ${which} item`).toStrictEqual(value);
		}
	},
);

Then(
	/^the node outputs (?:exactly )?(\d+) items, each with exactly the keys (.+)$/,
	(state: State, count: string, keys: string) => {
		const all = itemJson(outputItems(resultOf(state)));
		expect(all.length, 'number of output items').toBe(Number(count));
		all.forEach((json, index) => expectKeys(json, quotedIn(keys), `item ${index + 1}`));
	},
);

Then(/^the items have, in order, (event "[^"]+" with time .+)$/, (state: State, text: string) => {
	const expected = [...text.matchAll(/event "([^"]+)" with time (null|"[^"]*")/g)].map((match) => ({
		event: match[1],
		time: JSON.parse(match[2] as string) as unknown,
	}));
	expect(expected.length, 'events named in the step').toBe(4);
	const all = itemJson(outputItems(resultOf(state)));
	expect(all.map((json) => ({ event: json.event, time: json.time })), 'event and time of each item').toStrictEqual(expected);
});

Then(
	/^the items have, in order, body "([^"]+)" and event (.+)$/,
	(state: State, body: string, events: string) => {
		const expected = quotedIn(events).map((event) => ({ body, event }));
		expect(expected.length, 'events named in the step').toBe(4);
		const all = itemJson(outputItems(resultOf(state)));
		expect(all.map((json) => ({ body: json.body, event: json.event })), 'body and event of each item').toStrictEqual(expected);
	},
);

// Pairing

function expectPairing(items: Item[], expected: number[]): void {
	expect(items.length, 'number of output items').toBe(expected.length);
	expect(items.map(pairedIndex), 'the input item each output item is paired with').toStrictEqual(expected);
}

Then(
	/^the node outputs 8 items, the first four paired with input item 0 and the last four with input item 1$/,
	(state: State) => {
		const items = outputItems(resultOf(state));
		expectPairing(items, [0, 0, 0, 0, 1, 1, 1, 1]);
		for (const [index, json] of itemJson(items).entries()) {
			expect('error' in json, `output item ${index + 1} is an error item`).toBe(false);
		}
	},
);

Then(
	/^the node outputs 2 items, the first paired with input item 0 and the second with input item 1$/,
	(state: State) => {
		const items = outputItems(resultOf(state));
		expectPairing(items, [0, 1]);
		for (const [index, json] of itemJson(items).entries()) {
			expect('error' in json, `output item ${index + 1} is an error item`).toBe(false);
		}
	},
);

// Criterion 7

Then(
	/^the first output item is exactly \{"error": "([^"]+)"\} and is paired with input item (\d+)$/,
	(state: State, message: string, index: string) => {
		const items = outputItems(resultOf(state));
		expect(items.length, 'number of output items').toBeGreaterThan(0);
		const first = items[0] as Item;
		expect(first.json, 'the first output item').toStrictEqual({ error: message });
		expect(pairedIndex(first), 'the input item the first output item is paired with').toBe(Number(index));
	},
);

Then(
	/^the remaining output items are the simplified items of ([\w-]+), each paired with input item (\d+)$/,
	async (state: State, name: string, index: string) => {
		const roa32 = roa32Of(state);
		const items = outputItems(resultOf(state));
		const good = roa32.items?.[1];
		expect(good, 'the second input item').toBeDefined();
		const alone = await runNode({
			resource: roa32.resource,
			operation: roa32.operation,
			output: 'Simplified',
			items: [good as Setting[]],
			answers: [recordedAnswer(name)],
			continueOnFail: false,
		});
		expect(alone.requests, `requests sent for the second input alone with ${name}`).toBe(1);
		const expected = outputItems(alone);
		expect(expected.length, `simplified items of ${name}`).toBeGreaterThan(0);
		for (const [position, json] of itemJson(expected).entries()) {
			expect('error' in json, `simplified item ${position + 1} of ${name} is an error item`).toBe(false);
		}
		const rest = items.slice(1);
		expect(rest.length, 'number of output items after the error item').toBe(expected.length);
		rest.forEach((item, position) => {
			expect(comparable(item), `output item ${position + 2}`).toStrictEqual(comparable(expected[position] as Item));
			expect(pairedIndex(item), `the input item output item ${position + 2} is paired with`).toBe(Number(index));
		});
	},
);
