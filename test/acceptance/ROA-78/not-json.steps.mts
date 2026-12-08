// Step definitions for test/acceptance/ROA-78/not-json.feature (R-ER-09, R-ER-11, R-CA-11). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text in a shared directory does not run for these scenarios. The node is run by
// harness.mts. Nothing here reaches the network.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectItemCount,
	expectRequests,
	expectUnreadable,
	expectUnreadableItem,
	notJsonAnswer,
	operationOf,
	recordedAnswer,
	releaseClock,
	runNode,
	setClock,
	type Answer,
	type RunResult,
} from './harness.mts';

const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';

interface Roa78 {
	continueOnFail: boolean;
	resource?: string;
	operation?: string;
	output?: string;
	answer?: Answer;
	/** The node's static data as JSON text, kept from one execution to the next. */
	staticData: string;
	result?: RunResult;
	clockSet: boolean;
}

interface State {
	roa78?: Roa78;
}

function roa78Of(state: State): Roa78 {
	state.roa78 ??= { continueOnFail: false, staticData: '{}', clockSet: false };
	return state.roa78;
}

function resultOf(state: State): RunResult {
	const result = roa78Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Runs the node once in a new execution with the static data kept so far, and keeps what the run
// leaves in it, whether the run failed or not.
async function run(state: State): Promise<RunResult> {
	const roa78 = roa78Of(state);
	expect(roa78.resource, 'the node is set up').toBeDefined();
	expect(roa78.answer, 'MET has an answer').toBeDefined();
	const result = await runNode({
		resource: roa78.resource as string,
		operation: roa78.operation as string,
		output: roa78.output as string,
		answer: roa78.answer as Answer,
		continueOnFail: roa78.continueOnFail,
		staticData: roa78.staticData,
	});
	roa78.staticData = result.staticData;
	roa78.result = result;
	return result;
}

After(async (state: State) => {
	if (state.roa78?.clockSet === true) {
		releaseClock();
	}
});

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa78Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", its settings and Output "([^"]+)"$/,
	(state: State, resource: string, operation: string, output: string) => {
		operationOf(resource, operation);
		const roa78 = roa78Of(state);
		roa78.resource = resource;
		roa78.operation = operation;
		roa78.output = output;
	},
);

Given(
	/^MET answers with a body that is not JSON: content type "([^"]+)" and the body "([^"]*)"$/,
	(state: State, contentType: string, body: string) => {
		roa78Of(state).answer = notJsonAnswer(contentType, body);
	},
);

Given(new RegExp(`^the clock reads ${instant}$`), (state: State, at: string) => {
	roa78Of(state).clockSet = true;
	setClock(at);
});

Given(
	/^the node has run once, failed with the unreadable answer, and its static data was kept$/,
	async (state: State) => {
		const result = await run(state);
		expectUnreadable(result, 'the first run');
	},
);

// Running

When(/^the node runs for one input item$/, async (state: State) => {
	await run(state);
});

// The run of the new execution starts when MET's answer to it is given, in the next step. The
// node gets that answer only if it sends a request.
When(
	new RegExp(`^the clock reads ${instant} and the node runs again in a new execution with the same settings$`),
	(state: State, at: string) => {
		const roa78 = roa78Of(state);
		roa78.clockSet = true;
		setClock(at);
		roa78.answer = undefined;
		roa78.result = undefined;
	},
);

When(
	/^MET answers that request with (test\/fixtures\/[a-z]+\/[a-z0-9-]+\.json)$/,
	async (state: State, file: string) => {
		roa78Of(state).answer = recordedAnswer(file);
		await run(state);
	},
);

// Outcome

Then(/^exactly one request is sent$/, (state: State) => {
	expectRequests(resultOf(state), 1, 'the node');
});

Then(/^the item fails with the unreadable answer$/, (state: State) => {
	expectUnreadable(resultOf(state), 'the node');
});

Then(
	/^the node outputs exactly one item, \{"error": "MET Norway sent a response that could not be read"\}, paired with input item 0$/,
	(state: State) => {
		expectUnreadableItem(resultOf(state), 'the node');
	},
);

Then(/^the node outputs (\d+) items$/, (state: State, count: string) => {
	expectItemCount(resultOf(state), Number(count), 'the node');
});
