// Step definitions for test/acceptance/ROA-73/expression-error.feature (R-ER-11). See README.md in
// this directory. Every step of the feature is defined here, so a definition of the same text in a
// shared directory does not run for these scenarios. The node is run by harness.mts. Nothing here
// reaches the network.

import { ExpressionError, NodeOperationError } from 'n8n-workflow';
import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	bergenFixture,
	expectRecordedRequest,
	expectSimplified,
	expressionMessage,
	makeExpressionError,
	outputItems,
	pairedIndex,
	recordedAnswer,
	runNode,
	simplifiedItemsOf,
	type Answer,
	type Item,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa73 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	/** Settings every input item gets first, such as Detail. */
	common: Setting[];
	items: Setting[][];
	answers: Answer[];
	answerFile?: string;
	/** The object that reading Latitude throws. */
	thrown?: ExpressionError;
	result?: RunResult;
}

interface State {
	roa73?: Roa73;
}

function roa73Of(state: State): Roa73 {
	state.roa73 ??= {
		continueOnFail: false,
		resource: 'Forecast',
		operation: 'Get',
		common: [],
		items: [],
		answers: [],
	};
	return state.roa73;
}

function resultOf(state: State): RunResult {
	const result = roa73Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(state: State, inputs: number): Promise<void> {
	const roa73 = roa73Of(state);
	expect(roa73.items.length, 'input items').toBe(inputs);
	roa73.result = await runNode({
		resource: roa73.resource,
		operation: roa73.operation,
		items: roa73.items.map((settings) => [...roa73.common, ...settings]),
		answers: roa73.answers,
		continueOnFail: roa73.continueOnFail,
	});
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa73Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)" and Detail "([^"]+)"$/,
	(state: State, resource: string, operation: string, detail: string) => {
		const roa73 = roa73Of(state);
		roa73.resource = resource;
		roa73.operation = operation;
		roa73.common = [['Detail', detail]];
	},
);

Given(/^reading Latitude for input item 0 throws the expression error$/, (state: State) => {
	const roa73 = roa73Of(state);
	roa73.thrown = makeExpressionError();
	roa73.items = [[['Latitude', { throws: roa73.thrown }]]];
});

Given(
	/^two input items, the first whose Latitude throws the expression error when it is read, and the second with Latitude 60\.3913, Longitude 5\.3221 and Altitude 12$/,
	(state: State) => {
		const roa73 = roa73Of(state);
		roa73.thrown = makeExpressionError();
		roa73.items = [
			[['Latitude', { throws: roa73.thrown }]],
			[
				['Latitude', '60.3913'],
				['Longitude', '5.3221'],
				['Altitude', '12'],
			],
		];
	},
);

Given(/^MET answers the request of the second item with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa73 = roa73Of(state);
	roa73.answerFile = file;
	roa73.answers = [recordedAnswer(file)];
});

// Running

When(/^the node runs for one input item$/, async (state: State) => {
	await run(state, 1);
});

When(/^the node runs$/, async (state: State) => {
	await run(state, 2);
});

// Requests

Then(/^no request is sent$/, (state: State) => {
	expect(resultOf(state).sent, 'requests sent').toStrictEqual([]);
});

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	const roa73 = roa73Of(state);
	const result = resultOf(state);
	expect(result.sent.length, 'requests sent').toBe(1);
	expectRecordedRequest(result.sent[0], roa73.answerFile as string, 'the request of the second input item');
});

// The error with Continue On Fail off

Then(/^the node stops with the very object that reading Latitude threw$/, (state: State) => {
	const roa73 = roa73Of(state);
	const result = resultOf(state);
	expect(result.threw, 'execute threw').toBe(true);
	expect(roa73.thrown, 'the error reading Latitude throws').toBeDefined();
	const failure = result.failure;
	const shown = failure instanceof Error ? `${failure.constructor.name}: ${failure.message}` : String(failure);
	expect(failure === roa73.thrown, `execute threw the very object reading Latitude threw, not ${shown}`).toBe(true);
});

Then(
	/^that error's class is ExpressionError, its description is "([^"]+)" and its context's parameter is "([^"]+)"$/,
	(state: State, description: string, parameter: string) => {
		const failure = resultOf(state).failure;
		expect(failure, 'the class of the error').toBeInstanceOf(ExpressionError);
		expect(failure instanceof NodeOperationError, 'the error is no NodeOperationError').toBe(false);
		const error = failure as ExpressionError;
		expect(error.message, 'the message').toBe(expressionMessage);
		expect(error.description, 'the description').toBe(description);
		expect(error.context.parameter, 'the parameter of the context').toBe(parameter);
	},
);

// Output under Continue On Fail

Then(
	/^the first output item is exactly \{"error": "([^"]+)"\}, paired with input item 0$/,
	(state: State, message: string) => {
		const items = outputItems(resultOf(state));
		expect(items.length, 'output items').toBeGreaterThan(0);
		expect(items[0]?.json, 'the first output item').toStrictEqual({ error: message });
		expect(pairedIndex(items[0] as Item), 'the first output item is paired with').toBe(0);
	},
);

Then(
	/^the remaining output items are the simplified items of lf-compact-bergen\.json, each paired with input item 1$/,
	async (state: State) => {
		const roa73 = roa73Of(state);
		const items = outputItems(resultOf(state));
		const second = [...roa73.common, ...(roa73.items[1] ?? [])] as Array<[string, string]>;
		const expected = await simplifiedItemsOf(roa73.resource, roa73.operation, second, bergenFixture);
		expectSimplified(items.slice(1), expected, 1, 'the remaining output items');
	},
);
