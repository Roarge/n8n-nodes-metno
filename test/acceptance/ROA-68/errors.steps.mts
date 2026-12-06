// Step definitions for test/acceptance/ROA-68/errors.feature (R-ER-01 to R-ER-12, R-OUT-10). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text in a shared directory does not run for these scenarios. The node is run by
// harness.mts. Nothing here reaches the network.

import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	cutOffAnswer,
	deprecatedWarning,
	emptyAnswer,
	failingAnswer,
	htmlAnswer,
	marineFixture,
	outputItems,
	pairedIndex,
	recordedAlertIds,
	recordedAnswer,
	runAlerts,
	type Answer,
	type Item,
	type RunResult,
} from './harness.mts';

interface Roa68 {
	items: Array<Record<string, string>>;
	answers: Answer[];
	continueOnFail: boolean;
	result?: RunResult;
}

interface State {
	roa68?: Roa68;
}

function roa68Of(state: State): Roa68 {
	state.roa68 ??= { items: [{}], answers: [], continueOnFail: false };
	return state.roa68;
}

function resultOf(state: State): RunResult {
	const result = roa68Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// The error that execute threw.
function thrown(state: State): Error {
	const result = resultOf(state);
	expect(result.failure, 'execute did not throw').toBeDefined();
	expect(result.failure, 'the failure is an Error').toBeInstanceOf(Error);
	return result.failure as Error;
}

function errorText(error: unknown): string {
	return error instanceof Error ? `${error.constructor.name}: ${error.message}` : String(error);
}

// Setup

Given(
	'Weather Alert Get Many with Language "en", Geographic Domain "marine", Output Simplified and a usable credential',
	(state: State) => {
		// The settings are applied by harness.mts for every input item.
		roa68Of(state);
	},
);

Given('Continue On Fail on', (state: State) => {
	roa68Of(state).continueOnFail = true;
});

Given('two input items, the first with County "46" and the second with no County', (state: State) => {
	roa68Of(state).items = [{ County: '46' }, {}];
});

Given('three input items, with County "46", "50" and "18"', (state: State) => {
	roa68Of(state).items = [{ County: '46' }, { County: '50' }, { County: '18' }];
});

// Answers

Given(/^MET answers with status (\d+) as described above$/, (state: State, status: string) => {
	roa68Of(state).answers = [failingAnswer(Number(status))];
});

Given(/^MET answers the first request with status (\d+) as described in scenario 1$/, (state: State, status: string) => {
	roa68Of(state).answers[0] = failingAnswer(Number(status));
});

Given(/^MET answers the second request with test\/fixtures\/metalerts\/ma-current-en-marine\.json$/, (state: State) => {
	roa68Of(state).answers[1] = recordedAnswer(marineFixture);
});

Given('MET answers with the HTML response described above', (state: State) => {
	roa68Of(state).answers = [htmlAnswer()];
});

Given('MET answers with the cut-off response described above', (state: State) => {
	roa68Of(state).answers = [cutOffAnswer()];
});

Given('MET answers with the 203 response described above', (state: State) => {
	roa68Of(state).answers = [recordedAnswer(marineFixture, 203)];
});

Given('MET answers with the empty response described above', (state: State) => {
	roa68Of(state).answers = [emptyAnswer()];
});

// Running

When('the node runs for one input item', async (state: State) => {
	const roa68 = roa68Of(state);
	roa68.items = [{}];
	roa68.result = await runAlerts(roa68);
});

When('the node runs', async (state: State) => {
	const roa68 = roa68Of(state);
	roa68.result = await runAlerts(roa68);
});

// Errors thrown by execute

Then('the item fails with an API error', (state: State) => {
	const error = thrown(state);
	expect(error, `the error is an API error, not ${errorText(error)}`).toBeInstanceOf(NodeApiError);
});

Then('the item fails with an input error', (state: State) => {
	const error = thrown(state);
	expect(error, `the error is an input error, not ${errorText(error)}`).toBeInstanceOf(NodeOperationError);
	expect(error instanceof NodeApiError, `the error is an input error, not ${errorText(error)}`).toBe(false);
});

Then(/^the failure cause is ([a-z-]+)$/, (state: State, cause: string) => {
	const error = thrown(state) as Error & { failure?: { cause?: unknown } };
	if (cause === 'none') {
		expect(error.failure?.cause, 'failure.cause').toBeUndefined();
	} else {
		expect(error.failure?.cause, 'failure.cause').toBe(cause);
	}
});

Then(/^the message is "([^"]*)"$/, (state: State, message: string) => {
	expect(thrown(state).message).toBe(message);
});

// Requests

Then('exactly one request is sent', (state: State) => {
	expect(resultOf(state).sent.length, 'requests sent').toBe(1);
});

Then('exactly two requests are sent', (state: State) => {
	expect(resultOf(state).sent.length, 'requests sent').toBe(2);
});

// Output items

function expectErrorItem(item: Item | undefined, message: string, input: number, position: number): void {
	expect(item, `output item ${position}`).toBeDefined();
	expect((item as Item).json, `json of output item ${position}`).toStrictEqual({ error: message });
	expect(pairedIndex(item as Item), `input item paired with output item ${position}`).toBe(input);
}

Then(
	/^the first output item is exactly \{"error": "MET Norway is temporarily unavailable"\} and is paired with input item 0$/,
	(state: State) => {
		const items = outputItems(resultOf(state));
		expectErrorItem(items[0], 'MET Norway is temporarily unavailable', 0, 0);
	},
);

Then(
	'the next 29 output items are the simplified alerts of ma-current-en-marine.json, each paired with input item 1',
	(state: State) => {
		const items = outputItems(resultOf(state));
		const ids = recordedAlertIds(marineFixture);
		expect(ids.length, 'features in the recording').toBe(29);
		expect(items.length, 'output items: one error item and 29 alerts').toBe(30);
		ids.forEach((id, index) => {
			const item = items[index + 1] as Item;
			expect(item.json.error, `output item ${index + 1} holds no error`).toBeUndefined();
			expect(item.json.id, `id of output item ${index + 1}`).toBe(id);
			expect(item.json.lang, `lang of output item ${index + 1}`).toBe('en');
			expect(pairedIndex(item), `input item paired with output item ${index + 1}`).toBe(1);
		});
	},
);

Then(
	/^each of the three output items is exactly \{"error": "MET Norway is limiting requests from this n8n instance"\}, paired with its own input item$/,
	(state: State) => {
		const items = outputItems(resultOf(state));
		expect(items.length, 'output items').toBe(3);
		items.forEach((item, index) =>
			expectErrorItem(item, 'MET Norway is limiting requests from this n8n instance', index, index),
		);
	},
);

Then('the node outputs 29 items and does not fail', (state: State) => {
	const items = outputItems(resultOf(state));
	expect(items.length, 'output items').toBe(29);
	items.forEach((item, index) => expect(item.json.error, `output item ${index} holds no error`).toBeUndefined());
	expect(items.map((item) => item.json.id)).toStrictEqual(recordedAlertIds(marineFixture));
});

Then(
	'the source.warning of every item is "MET Norway marks this product version as deprecated or in beta."',
	(state: State) => {
		const items = outputItems(resultOf(state));
		expect(items.length, 'output items').toBeGreaterThan(0);
		items.forEach((item, index) => {
			const source = item.json.source as Record<string, unknown> | undefined;
			expect(source?.warning, `source.warning of output item ${index}`).toBe(deprecatedWarning);
		});
	},
);

Then('the node outputs no items', (state: State) => {
	expect(outputItems(resultOf(state)).length, 'output items').toBe(0);
});

Then('the item does not fail', (state: State) => {
	const items = outputItems(resultOf(state));
	items.forEach((item, index) => expect(item.json.error, `output item ${index} holds no error`).toBeUndefined());
});
