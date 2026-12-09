// Step definitions for test/acceptance/ROA-97/continue-on-fail.feature (R-ER-11, R-OUT-12). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text elsewhere does not run for these scenarios. The node is run by harness.mts. Nothing
// here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	brotliLabelledAnswer,
	expectExactKeys,
	expectFirstItemOutput,
	expectRequests,
	expectSameItems,
	firstItemAlone,
	fixtureJson,
	followingItems,
	outputItems,
	recordedAnswer,
	runNode,
	settingsOf,
	simplifiedItemsOf,
	type Answer,
	type NodeSetup,
	type RunResult,
	type Setting,
} from './harness.mts';

// Each step may run the node up to twice, and Ocean Forecast gives 195 items a run.
const stepTimeoutMs = 30_000;

interface Roa97 {
	setup?: NodeSetup;
	items: Setting[][];
	answers: Answer[];
	result?: RunResult;
	/** How many output items input item 0 has, once checked. */
	firstCount?: number;
}

interface State {
	roa97?: Roa97;
	config: { stepTimeout: number };
}

function roa97Of(state: State): Roa97 {
	state.roa97 ??= { items: [], answers: [] };
	return state.roa97;
}

function setupOf(state: State): NodeSetup {
	const setup = roa97Of(state).setup;
	expect(setup, 'the node is set up').toBeDefined();
	return setup as NodeSetup;
}

function resultOf(state: State): RunResult {
	const result = roa97Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

function firstCountOf(state: State): number {
	const count = roa97Of(state).firstCount;
	expect(count, 'the output for input item 0 has been checked').toBeDefined();
	return count as number;
}

async function run(state: State, answers: Answer[]): Promise<void> {
	const roa97 = roa97Of(state);
	expect(roa97.items.length, 'input items').toBe(2);
	roa97.answers = answers;
	roa97.result = await runNode({ ...setupOf(state), items: roa97.items, answers, continueOnFail: true });
}

// Setup

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", Output "(Simplified|Raw)" and Continue On Fail set$/,
	(state: State, resource: string, operation: string, output: string) => {
		state.config.stepTimeout = stepTimeoutMs;
		roa97Of(state).setup = { resource, operation, output };
	},
);

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", Output "Selected Fields" with Fields "([^"]+)" and Continue On Fail set$/,
	(state: State, resource: string, operation: string, fields: string) => {
		state.config.stepTimeout = stepTimeoutMs;
		roa97Of(state).setup = { resource, operation, output: 'Selected Fields', fields };
	},
);

// Running

When(
	/^the node runs with two input items, the first with (.+?) and the second with (.+)$/,
	(state: State, first: string, second: string) => {
		roa97Of(state).items = [settingsOf(first), settingsOf(second)];
	},
);

When(
	/^MET answers the first request with the recorded response ([a-z0-9-]+) and the second with the recorded response ([a-z0-9-]+)$/,
	async (state: State, first: string, second: string) => {
		await run(state, [recordedAnswer(first), recordedAnswer(second)]);
	},
);

When(
	/^MET answers the first request with the body of lf-compact-bergen and the header content-encoding "br", and the second with the recorded response (lf-compact-bergen)$/,
	async (state: State, second: string) => {
		await run(state, [brotliLabelledAnswer(), recordedAnswer(second)]);
	},
);

// Requests

Then(/^exactly (\d+) requests are sent$/, (state: State, count: string) => {
	expectRequests(resultOf(state), Number(count), 'the node');
});

// The output of input item 0

Then(
	/^the output for input item 0 is what the first input item alone gives with Continue On Fail off$/,
	async (state: State) => {
		const roa97 = roa97Of(state);
		const items = outputItems(resultOf(state), 'the node with Continue On Fail');
		const expected = await firstItemAlone(
			setupOf(state),
			roa97.items[0] as Setting[],
			roa97.answers[0] as Answer,
		);
		roa97.firstCount = expectFirstItemOutput(items, expected, 'the node');
	},
);

// The output of input item 1

Then(
	/^(\d+) output items follow, the simplified items of ([a-z0-9-]+), each paired with input item (\d+)$/,
	async (state: State, count: string, name: string, pairedWith: string) => {
		const items = outputItems(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, firstCountOf(state), Number(count), Number(pairedWith), 'the node');
		const expected = await simplifiedItemsOf(
			setupOf(state),
			roa97Of(state).items[1] as Setting[],
			name,
			Number(count),
		);
		expectSameItems(following, expected, `the items of ${name}`);
	},
);

Then(
	/^(\d+) output items follow, each with exactly the keys "([^"]+)" and "([^"]+)", each paired with input item (\d+)$/,
	(state: State, count: string, firstKey: string, secondKey: string, pairedWith: string) => {
		const items = outputItems(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, firstCountOf(state), Number(count), Number(pairedWith), 'the node');
		expectExactKeys(following, [firstKey, secondKey], 'the following items');
	},
);

Then(
	/^(\d+) output item follows, with data equal to the body of (lf-compact-bergen), paired with input item (\d+)$/,
	(state: State, count: string, name: string, pairedWith: string) => {
		const items = outputItems(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, firstCountOf(state), Number(count), Number(pairedWith), 'the node');
		following.forEach((item, index) => {
			expect(item.json.data, `the data of following item ${index + 1}`).toStrictEqual(fixtureJson(name));
		});
	},
);
