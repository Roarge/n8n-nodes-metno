// Step definitions for test/acceptance/ROA-77/empty-tide.feature (R-OUT-10, R-TD-05). See README.md
// in this directory. Every step of the feature is defined here, so a definition of the same text in
// a shared directory does not run for these scenarios. The node is run by harness.mts. Nothing here
// reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectFirstTotal,
	expectNoFailure,
	expectNoItems,
	expectOneTideRequest,
	expectTotalItems,
	expectUnreadableStop,
	outputItems,
	runTide,
	type AnswerName,
	type OutputName,
	type RunResult,
} from './harness.mts';

interface Roa77 {
	continueOnFail?: boolean;
	output?: OutputName;
	result?: RunResult;
}

interface State {
	roa77?: Roa77;
}

function roa77Of(state: State): Roa77 {
	state.roa77 ??= {};
	return state.roa77;
}

function resultOf(state: State): RunResult {
	const result = roa77Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(state: State, answer: AnswerName): Promise<void> {
	const roa77 = roa77Of(state);
	expect(roa77.continueOnFail, 'Continue On Fail is set').toBeDefined();
	expect(roa77.output, 'Output is set').toBeDefined();
	roa77.result = await runTide({
		output: roa77.output as OutputName,
		answer,
		continueOnFail: roa77.continueOnFail as boolean,
	});
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa77Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "(Simplified|Raw|Selected Fields)"$/,
	(state: State, output: string) => {
		roa77Of(state).output = output as OutputName;
	},
);

Given(
	/^a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "Selected Fields" with Fields "total"$/,
	(state: State) => {
		roa77Of(state).output = 'Selected Fields';
	},
);

// Running

When(
	/^the node runs for one input item and MET answers with (status 204 with no body|status 200 with an empty body|status 200 with a table and no rows)$/,
	async (state: State, answer: string) => {
		await run(state, answer as AnswerName);
	},
);

When(
	/^the node runs for one input item and MET answers with test\/fixtures\/tidalwater\/tw-harbor-oslo\.txt, served with the status and headers of its \.meta\.json$/,
	async (state: State) => {
		await run(state, 'the recorded table');
	},
);

// Outcome

Then(/^exactly one request is sent$/, (state: State) => {
	expectOneTideRequest(resultOf(state), 'the node');
});

Then(/^the node outputs no items$/, (state: State) => {
	expectNoItems(resultOf(state), 'the node');
});

Then(/^the execution does not fail$/, (state: State) => {
	expectNoFailure(resultOf(state), 'the node');
});

Then(/^the node outputs no items, so no item has an error key$/, (state: State) => {
	expectNoItems(resultOf(state), 'the node');
	expectNoFailure(resultOf(state), 'the node');
});

Then(/^the node stops with the unreadable answer$/, (state: State) => {
	expectUnreadableStop(resultOf(state), 'the node');
});

Then(/^the node outputs 721 items, each with exactly the keys "total" and "source"$/, (state: State) => {
	expectTotalItems(resultOf(state), 721, 'the node');
});

Then(/^the first item has total 0\.4$/, (state: State) => {
	expectFirstTotal(outputItems(resultOf(state), 'the node'), 0.4, 'the node');
});
