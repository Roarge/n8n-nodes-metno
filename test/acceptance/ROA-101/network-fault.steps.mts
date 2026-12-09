// Step definitions for test/acceptance/ROA-101/network-fault.feature (R-ER-11, R-OUT-12, R-CA-14,
// R-REQ-05). See README.md in this directory. Every step of the feature is defined here, so a
// definition of the same text elsewhere does not run for these scenarios. The node is run by
// harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectFirstItemOutput,
	expectOnlyErrorText,
	expectRequests,
	expectSameItems,
	firstItemAloneAfterFault,
	followingItems,
	itemsOf,
	networkFault,
	recordedAnswer,
	runNode,
	settingsOf,
	simplifiedItemsOf,
	type InputItem,
	type RunResult,
	type RunSetup,
} from './harness.mts';

// Each step may run the node up to twice.
const stepTimeoutMs = 30_000;

type NodeSetup = Pick<RunSetup, 'resource' | 'operation' | 'common'>;

interface NetworkState {
	setup?: NodeSetup;
	items: InputItem[];
	result?: RunResult;
	/** How many output items input item 0 has, once checked. */
	firstCount?: number;
}

interface State {
	roa101network?: NetworkState;
	config: { stepTimeout: number };
}

function networkOf(state: State): NetworkState {
	state.roa101network ??= { items: [] };
	return state.roa101network;
}

function setupOf(state: State): NodeSetup {
	const setup = networkOf(state).setup;
	expect(setup, 'the node is set up').toBeDefined();
	return setup as NodeSetup;
}

function resultOf(state: State): RunResult {
	const result = networkOf(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

function firstCountOf(state: State): number {
	const count = networkOf(state).firstCount;
	expect(count, 'the output for input item 0 has been checked').toBeDefined();
	return count as number;
}

// Setup

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", Output "(Simplified)" and Continue On Fail set$/,
	(state: State, resource: string, operation: string, output: string) => {
		state.config.stepTimeout = stepTimeoutMs;
		networkOf(state).setup = { resource, operation, common: [['Output', output]] };
	},
);

// Running

When(
	/^the node runs with two input items, the first with (.+?) and the second with (.+)$/,
	(state: State, first: string, second: string) => {
		networkOf(state).items = [{ settings: settingsOf(first) }, { settings: settingsOf(second) }];
	},
);

When(
	/^the first request fails on the network and MET answers the second with the recorded response ([a-z0-9-]+)$/,
	async (state: State, second: string) => {
		const network = networkOf(state);
		expect(network.items.length, 'input items').toBe(2);
		network.result = await runNode({
			...setupOf(state),
			items: network.items,
			replies: [networkFault, recordedAnswer(second)],
			continueOnFail: true,
		});
	},
);

// Requests

Then(/^exactly (\d+) requests? (?:are|is) sent$/, (state: State, count: string) => {
	expectRequests(resultOf(state), Number(count), 'the node');
});

// The output of input item 0

Then(
	/^the output for input item 0 is what the first input item alone gives with Continue On Fail off$/,
	async (state: State) => {
		const network = networkOf(state);
		const items = itemsOf(resultOf(state), 'the node with Continue On Fail');
		const expected = await firstItemAloneAfterFault(setupOf(state), network.items[0] as InputItem);
		network.firstCount = expectFirstItemOutput(items, expected, 'the node');
	},
);

// The output of input item 1

Then(
	/^(\d+) output items follow, the simplified items of ([a-z0-9-]+), each paired with input item (\d+)$/,
	async (state: State, count: string, name: string, pairedWith: string) => {
		const items = itemsOf(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, firstCountOf(state), Number(count), Number(pairedWith), 'the node');
		const setup = setupOf(state);
		const second = networkOf(state).items[1] as InputItem;
		const expected = await simplifiedItemsOf(setup.resource, setup.operation, second.settings, name, Number(count));
		expectSameItems(following, expected, `the items of ${name}`);
	},
);

Then(
	/^exactly (\d+) output item follows, holding only the key "error" with a text value, paired with input item (\d+)$/,
	(state: State, count: string, pairedWith: string) => {
		const items = itemsOf(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, firstCountOf(state), Number(count), Number(pairedWith), 'the node');
		expectOnlyErrorText(following, 'the following items');
	},
);
