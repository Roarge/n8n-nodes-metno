// Step definitions for test/acceptance/ROA-105/coordinates.feature (R-CO-02, R-CO-03, R-AL-03,
// R-TR-01, R-ER-11). See README.md in this directory. Every step of the feature is defined here, so
// a definition of the same text in a shared directory does not run for these scenarios. The node
// and the trigger are run by harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectErrorItemFirst,
	expectInputErrorMessage,
	expectOnlySecondRequest,
	expectRefusedWith,
	expectRemainingSimplified,
	parseInput,
	pollTrigger,
	recordedAnswer,
	runNode,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa105 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	items: Setting[][];
	triggerSettings?: Setting[];
	answer?: Answer;
	answerFile?: string;
	result?: RunResult;
}

interface State {
	roa105?: Roa105;
}

function roa105Of(state: State): Roa105 {
	state.roa105 ??= {
		continueOnFail: false,
		resource: '',
		operation: '',
		items: [],
	};
	return state.roa105;
}

function resultOf(state: State): RunResult {
	const result = roa105Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa105Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/,
	(state: State, resource: string, operation: string) => {
		const roa105 = roa105Of(state);
		roa105.resource = resource;
		roa105.operation = operation;
	},
);

Given(/^one input item with (.+)$/, (state: State, input: string) => {
	roa105Of(state).items = [parseInput(input)];
});

Given(
	/^two input items, the first with (.+), and the second with (.+)$/,
	(state: State, refused: string, good: string) => {
		roa105Of(state).items = [parseInput(refused), parseInput(good)];
	},
);

Given(/^a MET Norway Weather Alert Trigger with (.+) and an empty store$/, (state: State, settings: string) => {
	roa105Of(state).triggerSettings = parseInput(settings);
});

Given(/^MET answers (?:any|each) request with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa105 = roa105Of(state);
	roa105.answerFile = file;
	roa105.answer = recordedAnswer(file);
});

// Running

When(/^the node runs$/, async (state: State) => {
	const roa105 = roa105Of(state);
	expect(roa105.items.length, 'input items').toBeGreaterThan(0);
	roa105.result = await runNode({
		resource: roa105.resource,
		operation: roa105.operation,
		items: roa105.items,
		answer: roa105.answer,
		continueOnFail: roa105.continueOnFail,
	});
});

When(/^n8n polls the trigger$/, async (state: State) => {
	const roa105 = roa105Of(state);
	expect(roa105.triggerSettings, 'the trigger has no settings').toBeDefined();
	roa105.result = await pollTrigger(roa105.triggerSettings as Setting[], roa105.answer);
});

// Outcome with Continue On Fail off

Then(/^no request is sent$/, (state: State) => {
	expect(resultOf(state).sent, 'requests sent').toStrictEqual([]);
});

Then(/^the node stops with an input error whose message is "([^"]*)"$/, (state: State, message: string) => {
	expectRefusedWith(resultOf(state), message, 'the node');
});

Then(/^the poll raises an input error whose message is "([^"]*)"$/, (state: State, message: string) => {
	expectInputErrorMessage(resultOf(state), message, 'the poll');
});

// Outcome with Continue On Fail on

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	expectOnlySecondRequest(resultOf(state), roa105Of(state).answerFile as string, 'the run');
});

Then(
	/^the first output item is exactly \{"error": "([^"]*)"\}, paired with input item 0$/,
	(state: State, message: string) => {
		expectErrorItemFirst(resultOf(state), message, 'the run');
	},
);

Then(
	/^the remaining output items are the simplified items of (\S+\.json), each paired with input item 1$/,
	async (state: State, name: string) => {
		const roa105 = roa105Of(state);
		const answerFile = roa105.answerFile as string;
		expect(answerFile.endsWith(`/${name}`), `the answer of the scenario is ${name}`).toBe(true);
		await expectRemainingSimplified(
			roa105.resource,
			roa105.operation,
			roa105.items[1] as Setting[],
			answerFile,
			resultOf(state),
			'the run',
		);
	},
);
