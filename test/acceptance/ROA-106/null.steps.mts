// Step definitions for test/acceptance/ROA-106/null.feature (R-AL-07, R-AL-10, R-AQ-01, R-ER-11,
// R-REQ-03, R-TD-01). See README.md in this directory. Every step of the feature is defined here,
// so a definition of the same text in a shared directory does not run for these scenarios. The
// node is run by harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	comparable,
	emptyItem,
	everyRequest,
	expectRecordedRequest,
	expectRequest,
	expectSameError,
	expectSimplified,
	inputError,
	nullItem,
	outputItems,
	pairedIndex,
	recordedAnswer,
	refusalOf,
	runNode,
	simplifiedItemsOf,
	tideFile,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa106 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	items: Setting[][];
	/** The settings written after the null parameter of a single input item. */
	settings: string;
	answers: Answer[];
	result?: RunResult;
}

interface State {
	roa106?: Roa106;
}

function roa106Of(state: State): Roa106 {
	state.roa106 ??= {
		continueOnFail: false,
		resource: '',
		operation: '',
		items: [],
		settings: '',
		answers: [],
	};
	return state.roa106;
}

function resultOf(state: State): RunResult {
	const result = roa106Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa106Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/,
	(state: State, resource: string, operation: string) => {
		const roa106 = roa106Of(state);
		roa106.resource = resource;
		roa106.operation = operation;
	},
);

Given(
	/^one input item with (Language|Variable|Alert ID or URL|Harbour|Station) set to an expression that resolves to null(.*)$/,
	(state: State, parameter: string, settings: string) => {
		const roa106 = roa106Of(state);
		roa106.settings = settings;
		roa106.items = [nullItem(parameter, settings)];
	},
);

Given(
	/^two input items, the first with Harbour set to an expression that resolves to null and the second with Harbour "oslo"$/,
	(state: State) => {
		roa106Of(state).items = [[['Harbour', null]], [['Harbour', 'oslo']]];
	},
);

Given(/^MET answers with (test\/fixtures\/\S+)$/, (state: State, file: string) => {
	roa106Of(state).answers = [recordedAnswer(file)];
});

Given(/^MET answers (?:any|each) request with (test\/fixtures\/\S+)$/, (state: State, file: string) => {
	roa106Of(state).answers = everyRequest(file);
});

// Running

When(/^the node runs$/, async (state: State) => {
	const roa106 = roa106Of(state);
	expect(roa106.items.length, 'input items').toBeGreaterThan(0);
	roa106.result = await runNode({
		resource: roa106.resource,
		operation: roa106.operation,
		items: roa106.items,
		answers: roa106.answers,
		continueOnFail: roa106.continueOnFail,
	});
});

// Requests

Then(/^exactly one request is sent$/, (state: State) => {
	expect(resultOf(state).sent.length, 'requests sent').toBe(1);
});

Then(/^no request is sent$/, (state: State) => {
	expect(resultOf(state).sent, 'requests sent').toStrictEqual([]);
});

Then(
	/^its path is (\S+) and its query holds exactly (.+), in any order$/,
	(state: State, path: string, query: string) => {
		expectRequest(resultOf(state).sent[0], path, query, 'the request');
	},
);

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	const result = resultOf(state);
	expect(result.sent.length, 'requests sent').toBe(1);
	expectRecordedRequest(result.sent[0], tideFile, 'the request of the second input item');
});

// Output

Then(
	/^the node outputs the simplified items of (test\/fixtures\/\S+) and does not fail$/,
	async (state: State, file: string) => {
		const roa106 = roa106Of(state);
		const items = outputItems(resultOf(state));
		const expected = await simplifiedItemsOf(roa106.resource, roa106.operation, emptyItem(roa106.settings), file);
		expect(items.map(comparable), 'the output items').toStrictEqual(expected.map(comparable));
	},
);

Then(
	/^the first output item is exactly \{"error": m\}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off$/,
	async (state: State) => {
		const roa106 = roa106Of(state);
		const items = outputItems(resultOf(state));
		expect(items.length, 'output items').toBeGreaterThan(0);
		const refusal = await refusalOf(
			roa106.resource,
			roa106.operation,
			roa106.items[0] as Setting[],
			everyRequest(tideFile),
			'the first input item alone',
		);
		expect(items[0]?.json, 'the first output item').toStrictEqual({ error: refusal.message });
		expect(pairedIndex(items[0] as never), 'the first output item is paired with').toBe(0);
	},
);

Then(
	/^the remaining output items are the simplified items of tw-harbor-oslo\.txt, each paired with input item 1$/,
	async (state: State) => {
		const roa106 = roa106Of(state);
		const items = outputItems(resultOf(state));
		const expected = await simplifiedItemsOf(roa106.resource, roa106.operation, roa106.items[1] as Setting[], tideFile);
		expectSimplified(items.slice(1), expected, 1, 'the remaining output items');
	},
);

// Failures

Then(
	/^the node stops with the same input error, with the same message, as it gives for (?:Alert ID or URL|Harbour|Station) left empty(.*)$/,
	async (state: State, settings: string) => {
		const roa106 = roa106Of(state);
		const error = inputError(resultOf(state), 'the node');
		const empty = await refusalOf(
			roa106.resource,
			roa106.operation,
			emptyItem(settings),
			roa106.answers,
			'the parameter left empty',
		);
		expectSameError(error, empty, 'the node');
	},
);
