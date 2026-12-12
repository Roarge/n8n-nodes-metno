// Step definitions for test/acceptance/ROA-103/pause.feature (R-ER-13, R-CA-06, R-ER-11, R-CA-14,
// R-ER-05, R-ER-12). See README.md in this directory. Every step of the feature is defined here, so
// a definition of the same text in a shared directory does not run for these scenarios. The node is
// run by harness.mts. Nothing here reaches the network.

import { Given, Then, When, type DataTable } from 'quickpickle';
import { expect } from 'vitest';
import {
	answer429,
	answer429InBr,
	expectApiError,
	expectErrorItem,
	expectOnlyForecastRequest,
	expectRequests,
	expectStoredItems,
	forecastRowInputs,
	newSession,
	outputItems,
	parseInputs,
	parseSettings,
	recordedAnswer,
	runNode,
	simplifiedBergenItems,
	type Answer,
	type RunResult,
	type Session,
	type Setting,
} from './harness.mts';

interface Roa103 {
	continueOnFail: boolean;
	session?: Session;
	/** Settings every input item starts with, such as Detail Compact for a Forecast node. */
	base: Setting[];
	items: Setting[][];
	answers: Answer[];
	rest?: Answer;
	result?: RunResult;
	/** The position of the next output item a step reads. */
	cursor: number;
}

interface State {
	roa103?: Roa103;
}

function roa103Of(state: State): Roa103 {
	state.roa103 ??= { continueOnFail: true, base: [], items: [], answers: [], cursor: 0 };
	return state.roa103;
}

function sessionOf(roa103: Roa103): Session {
	expect(roa103.session, 'the scenario has not set up the node').toBeDefined();
	return roa103.session as Session;
}

function resultOf(state: State): RunResult {
	const result = roa103Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(roa103: Roa103, items: Setting[][]): Promise<void> {
	const session = sessionOf(roa103);
	session.continueOnFail = roa103.continueOnFail;
	roa103.items = items;
	roa103.result = await runNode(session, items, roa103.answers, roa103.rest);
	roa103.cursor = 0;
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa103Of(state).continueOnFail = setting === 'on';
});

Given('a Forecast node with an empty store', (state: State) => {
	const roa103 = roa103Of(state);
	roa103.session = newSession('Forecast', 'Get');
	roa103.base = [['Detail', 'Compact']];
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)" and an empty store$/,
	(state: State, resource: string, operation: string) => {
		const roa103 = roa103Of(state);
		roa103.session = newSession(resource, operation);
		roa103.base = [];
	},
);

Given(/^the clock reads (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)$/, (state: State, at: string) => {
	sessionOf(roa103Of(state)).clock = at;
});

Given(/^three input items, with (.+)$/, (state: State, text: string) => {
	const roa103 = roa103Of(state);
	const items = parseInputs(text);
	expect(items.length, `input items in ${text}`).toBe(3);
	roa103.items = items.map((settings) => [...roa103.base, ...settings]);
});

Given(
	/^two input items, the first with (.+) and the second with (.+)$/,
	(state: State, first: string, second: string) => {
		const roa103 = roa103Of(state);
		roa103.items = [
			[...roa103.base, ...parseSettings(first)],
			[...roa103.base, ...parseSettings(second)],
		];
	},
);

Given('the node, the clock and the three input items of the Forecast row of scenario 2', (state: State) => {
	const roa103 = roa103Of(state);
	roa103.session = newSession('Forecast', 'Get', '2026-12-03T12:00:00Z');
	roa103.base = [];
	roa103.items = parseInputs(forecastRowInputs);
});

Given(/^MET answers with the recorded response (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa103 = roa103Of(state);
	roa103.answers = [];
	roa103.rest = recordedAnswer(file);
});

Given('MET answers with a 429', (state: State) => {
	const roa103 = roa103Of(state);
	roa103.answers = [];
	roa103.rest = answer429();
});

Given(/^MET answers the first request with a 429( in br)?$/, (state: State, inBr: string | undefined) => {
	const roa103 = roa103Of(state);
	roa103.answers = [inBr === ' in br' ? answer429InBr() : answer429()];
	roa103.rest = undefined;
});

// Running

When(/^the node runs for one input item with (.+)$/, async (state: State, text: string) => {
	const roa103 = roa103Of(state);
	await run(roa103, [[...roa103.base, ...parseSettings(text)]]);
});

When('the node runs for four input items, in this order:', async (state: State, table: DataTable) => {
	const roa103 = roa103Of(state);
	const rows = table.hashes();
	expect(rows.length, 'rows of the table').toBe(4);
	const items = rows.map((row) => {
		const settings: Setting[] = [...roa103.base];
		for (const name of ['Latitude', 'Longitude', 'Altitude']) {
			const cell = String(row[name] ?? '').trim();
			if (cell !== '') {
				settings.push([name, cell]);
			}
		}
		return settings;
	});
	await run(roa103, items);
});

When('the node runs', async (state: State) => {
	const roa103 = roa103Of(state);
	await run(roa103, roa103.items);
});

// Checks

Then('exactly one request is sent', (state: State) => {
	expectRequests(resultOf(state), 1);
});

Then('exactly one request is sent, for input item 0', (state: State) => {
	const roa103 = roa103Of(state);
	const first = roa103.items[0] as Setting[];
	const valueOf = (name: string): string => {
		const found = first.find(([settingName]) => settingName === name);
		expect(found, `${name} of input item 0`).toBeDefined();
		return (found as Setting)[1] as string;
	};
	expectOnlyForecastRequest(resultOf(state), valueOf('Latitude'), valueOf('Longitude'));
});

Then(/^the node outputs (\d+) items$/, (state: State, count: string) => {
	expect(outputItems(resultOf(state)).length, 'output items').toBe(Number(count));
});

Then(
	/^the (first|second|third|next|last) output item is exactly (\{.*\}), paired with input item (\d+)$/,
	(state: State, which: string, text: string, pairedWith: string) => {
		const roa103 = roa103Of(state);
		const items = outputItems(resultOf(state));
		const expected = JSON.parse(text) as Record<string, unknown>;
		expect(Object.keys(expected), 'the item the issue gives').toStrictEqual(['error']);
		const positions: Record<string, number> = {
			first: 0,
			second: 1,
			third: 2,
			next: roa103.cursor,
			last: items.length - 1,
		};
		const position = positions[which] as number;
		expectErrorItem(items, position, String(expected.error), Number(pairedWith));
		roa103.cursor = position + 1;
	},
);

Then(
	/^the next (\d+) output items are the simplified items of lf-compact-bergen\.json, each with source\.fromStore true and paired with input item (\d+)$/,
	async (state: State, count: string, pairedWith: string) => {
		const roa103 = roa103Of(state);
		const items = outputItems(resultOf(state));
		const expected = await simplifiedBergenItems();
		expect(expected.length, 'simplified items of lf-compact-bergen.json').toBe(Number(count));
		const actual = items.slice(roa103.cursor, roa103.cursor + Number(count));
		expectStoredItems(actual, expected, Number(pairedWith));
		roa103.cursor += Number(count);
	},
);

Then(/^the node stops with the API error "([^"]+)"$/, (state: State, message: string) => {
	expectApiError(resultOf(state), message);
});
