// Step definitions for test/acceptance/ROA-107/refused.feature (R-AL-01, R-AL-10, R-ER-11, R-TR-01,
// R-TR-06, R-TR-07). See README.md in this directory. Every step of the feature is defined here, so
// a definition of the same text in a shared directory does not run for these scenarios. The node
// and the trigger are run by harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectErrorItemFirst,
	expectOnlySecondRequest,
	expectRefused,
	expectRemainingSimplified,
	expectTriggerInputError,
	parseInput,
	recordedAnswer,
	runNode,
	runTrigger,
	type Answer,
	type Mode,
	type RunResult,
	type Setting,
	type TriggerRun,
} from './harness.mts';

interface Roa107 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	items: Setting[][];
	triggerSettings?: Setting[];
	includeActive?: boolean;
	answer?: Answer;
	answerFile?: string;
	result?: RunResult;
	triggerRun?: TriggerRun;
}

interface State {
	roa107?: Roa107;
}

function roa107Of(state: State): Roa107 {
	state.roa107 ??= {
		continueOnFail: false,
		resource: '',
		operation: '',
		items: [],
	};
	return state.roa107;
}

function resultOf(state: State): RunResult {
	const result = roa107Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

function triggerRunOf(state: State): TriggerRun {
	const run = roa107Of(state).triggerRun;
	expect(run, 'the trigger has not run').toBeDefined();
	return run as TriggerRun;
}

function answerFileOf(state: State): string {
	const file = roa107Of(state).answerFile;
	expect(file, 'the scenario gives no answer').toBeDefined();
	return file as string;
}

// Setup of the node

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa107Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/,
	(state: State, resource: string, operation: string) => {
		const roa107 = roa107Of(state);
		roa107.resource = resource;
		roa107.operation = operation;
	},
);

Given(/^one input item with (.+)$/, (state: State, input: string) => {
	roa107Of(state).items = [parseInput(input)];
});

Given(
	/^two input items, the first with (.+) and the second with (.+)$/,
	(state: State, refused: string, good: string) => {
		roa107Of(state).items = [parseInput(refused), parseInput(good)];
	},
);

// Setup of the trigger

Given(
	/^a MET Norway Weather Alert Trigger with (.+?)(?:, Include Alerts Active at Start (on|off))? and an empty store$/,
	(state: State, settings: string, includeActive: string | undefined) => {
		const roa107 = roa107Of(state);
		roa107.triggerSettings = parseInput(settings);
		roa107.includeActive = includeActive === undefined ? undefined : includeActive === 'on';
	},
);

// Answers

Given(/^MET answers (?:any|each) request with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa107 = roa107Of(state);
	roa107.answerFile = file;
	roa107.answer = recordedAnswer(file);
});

// Running

When(/^the node runs$/, async (state: State) => {
	const roa107 = roa107Of(state);
	expect(roa107.items.length, 'input items').toBeGreaterThan(0);
	roa107.result = await runNode({
		resource: roa107.resource,
		operation: roa107.operation,
		items: roa107.items,
		answer: roa107.answer,
		continueOnFail: roa107.continueOnFail,
	});
});

async function runTheTrigger(state: State, mode: Mode): Promise<void> {
	const roa107 = roa107Of(state);
	expect(roa107.triggerSettings, 'the trigger has no settings').toBeDefined();
	roa107.triggerRun = await runTrigger(
		{
			settings: roa107.triggerSettings as Setting[],
			includeActive: roa107.includeActive,
			answerFile: answerFileOf(state),
		},
		mode,
	);
}

When(/^n8n polls the trigger$/, async (state: State) => {
	await runTheTrigger(state, 'trigger');
});

When(/^the trigger runs in manual mode$/, async (state: State) => {
	await runTheTrigger(state, 'manual');
});

// Outcome of a refusal

Then(/^no request is sent$/, (state: State) => {
	const roa107 = roa107Of(state);
	const sent = roa107.triggerRun !== undefined ? roa107.triggerRun.sent : resultOf(state).sent;
	expect(sent, 'requests sent').toStrictEqual([]);
});

Then(/^the node stops with an input error$/, (state: State) => {
	expectRefused(resultOf(state), 'the node');
});

Then(/^the (?:poll|run) raises an input error$/, (state: State) => {
	expectTriggerInputError(triggerRunOf(state), 'the trigger');
});

// Outcome with Continue On Fail on

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	expectOnlySecondRequest(resultOf(state), answerFileOf(state), 'the run');
});

Then(
	/^the first output item is exactly \{"error": m\}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off$/,
	async (state: State) => {
		const roa107 = roa107Of(state);
		await expectErrorItemFirst(roa107, answerFileOf(state), resultOf(state), 'the run');
	},
);

Then(
	/^the remaining output items are the simplified items of (test\/fixtures\/\S+\.json), each paired with input item 1$/,
	async (state: State, file: string) => {
		const roa107 = roa107Of(state);
		expect(file, 'the answer of the scenario').toBe(answerFileOf(state));
		await expectRemainingSimplified(roa107, file, resultOf(state), 'the run');
	},
);
