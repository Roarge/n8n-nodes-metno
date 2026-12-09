// Step definitions for test/acceptance/ROA-102/refused.feature (R-FC-01, R-REQ-03, R-AQ-01,
// R-AL-01, R-ER-11). See README.md in this directory. Every step of the feature is defined here, so
// a definition of the same text in a shared directory does not run for these scenarios. The node
// is run by harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefused,
	expectRemainingSimplified,
	parseInput,
	recordedAnswer,
	runNode,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa102 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	items: Setting[][];
	answer?: Answer;
	answerFile?: string;
	result?: RunResult;
}

interface State {
	roa102?: Roa102;
}

function roa102Of(state: State): Roa102 {
	state.roa102 ??= {
		continueOnFail: false,
		resource: '',
		operation: '',
		items: [],
	};
	return state.roa102;
}

function resultOf(state: State): RunResult {
	const result = roa102Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa102Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/,
	(state: State, resource: string, operation: string) => {
		const roa102 = roa102Of(state);
		roa102.resource = resource;
		roa102.operation = operation;
	},
);

Given(/^one input item with (.+)$/, (state: State, input: string) => {
	roa102Of(state).items = [parseInput(input)];
});

Given(
	/^two input items, the first with (.+) and the second with (.+)$/,
	(state: State, refused: string, good: string) => {
		roa102Of(state).items = [parseInput(refused), parseInput(good)];
	},
);

Given(/^MET answers (?:any|each) request with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa102 = roa102Of(state);
	roa102.answerFile = file;
	roa102.answer = recordedAnswer(file);
});

// Running

When(/^the node runs$/, async (state: State) => {
	const roa102 = roa102Of(state);
	expect(roa102.items.length, 'input items').toBeGreaterThan(0);
	roa102.result = await runNode({
		resource: roa102.resource,
		operation: roa102.operation,
		items: roa102.items,
		answer: roa102.answer,
		continueOnFail: roa102.continueOnFail,
	});
});

// Outcome with Continue On Fail off

Then(/^no request is sent$/, (state: State) => {
	expect(resultOf(state).sent, 'requests sent').toStrictEqual([]);
});

Then(/^the node stops with an input error$/, (state: State) => {
	expectRefused(resultOf(state), 'the node');
});

// Outcome with Continue On Fail on

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	expectOnlySecondRequest(resultOf(state), roa102Of(state).answerFile as string, 'the run');
});

Then(
	/^the first output item is exactly \{"error": m\}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off$/,
	async (state: State) => {
		const roa102 = roa102Of(state);
		await expectErrorItemFirst(roa102, roa102.answerFile as string, resultOf(state), 'the run');
	},
);

Then(
	/^the remaining output items are the simplified items of (test\/fixtures\/\S+\.json), each paired with input item 1$/,
	async (state: State, file: string) => {
		const roa102 = roa102Of(state);
		expect(file, 'the answer of the scenario').toBe(roa102.answerFile);
		await expectRemainingSimplified(roa102, file, resultOf(state), 'the run');
	},
);
