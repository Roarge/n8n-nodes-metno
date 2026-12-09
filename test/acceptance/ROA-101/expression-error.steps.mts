// Step definitions for test/acceptance/ROA-101/expression-error.feature (R-ER-11, R-OUT-12). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text elsewhere does not run for these scenarios. The node is run by harness.mts. Nothing
// here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	bergenFixture,
	expectBergenRequestOnly,
	expectExactKeys,
	expectExpressionErrorItem,
	expectSameItems,
	followingItems,
	itemsOf,
	recordedAnswer,
	runNode,
	settingsOfText,
	simplifiedItemsOf,
	type InputItem,
	type Reply,
	type RunResult,
	type Setting,
	type ThrowingParameter,
} from './harness.mts';

// A step may run the node twice.
const stepTimeoutMs = 30_000;

interface ExpressionState {
	continueOnFail?: boolean;
	resource?: string;
	operation?: string;
	common: Setting[];
	items: InputItem[];
	replies: Reply[];
	result?: RunResult;
}

interface State {
	roa101expression?: ExpressionState;
	config: { stepTimeout: number };
}

function expressionOf(state: State): ExpressionState {
	state.roa101expression ??= { common: [], items: [], replies: [] };
	return state.roa101expression;
}

function resultOf(state: State): RunResult {
	const result = expressionOf(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Setup

Given(/^Continue On Fail on$/, (state: State) => {
	state.config.stepTimeout = stepTimeoutMs;
	expressionOf(state).continueOnFail = true;
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)", Detail "([^"]+)" and Output "([^"]+)"$/,
	(state: State, resource: string, operation: string, detail: string, output: string) => {
		Object.assign(expressionOf(state), { resource, operation, common: [['Detail', detail], ['Output', output]] });
	},
);

Given(
	/^a MET Norway Weather node with Resource "([^"]+)", Operation "([^"]+)" and Detail "([^"]+)"$/,
	(state: State, resource: string, operation: string, detail: string) => {
		Object.assign(expressionOf(state), { resource, operation, common: [['Detail', detail]] });
	},
);

Given(
	/^two input items, the first with (.+?) and an? (Output|Fields) that throws the expression error when it is read, and the second with (.+)$/,
	(state: State, first: string, parameter: string, second: string) => {
		expressionOf(state).items = [
			{ settings: settingsOfText(first), throwing: parameter.toLowerCase() as ThrowingParameter },
			{ settings: settingsOfText(second) },
		];
	},
);

Given(
	/^MET answers the request of the second item with (test\/fixtures\/locationforecast\/lf-compact-bergen\.json)$/,
	(state: State, file: string) => {
		expect(file).toBe(bergenFixture);
		expressionOf(state).replies = [recordedAnswer('lf-compact-bergen')];
	},
);

// Running

When(/^the node runs$/, async (state: State) => {
	const expression = expressionOf(state);
	expect(expression.continueOnFail, 'Continue On Fail is set').toBe(true);
	expect(expression.items.length, 'input items').toBe(2);
	expression.result = await runNode({
		resource: expression.resource as string,
		operation: expression.operation as string,
		common: expression.common,
		items: expression.items,
		replies: expression.replies,
		continueOnFail: true,
	});
});

// Checks

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	expectBergenRequestOnly(resultOf(state), 'the node');
});

Then(
	/^the first output item is exactly \{"error": "invalid syntax"\}, paired with input item 0$/,
	(state: State) => {
		expectExpressionErrorItem(itemsOf(resultOf(state), 'the node with Continue On Fail'), 'the node');
	},
);

Then(
	/^(\d+) output items follow, each with exactly the keys "([^"]+)" and "([^"]+)", each paired with input item (\d+)$/,
	(state: State, count: string, firstKey: string, secondKey: string, pairedWith: string) => {
		const items = itemsOf(resultOf(state), 'the node with Continue On Fail');
		const following = followingItems(items, 1, Number(count), Number(pairedWith), 'the node');
		expectExactKeys(following, [firstKey, secondKey], 'the following items');
	},
);

Then(
	/^the remaining output items are the simplified items of lf-compact-bergen\.json, each paired with input item (\d+)$/,
	async (state: State, pairedWith: string) => {
		const expression = expressionOf(state);
		const items = itemsOf(resultOf(state), 'the node with Continue On Fail');
		const second = expression.items[1] as InputItem;
		const expected = await simplifiedItemsOf(
			expression.resource as string,
			expression.operation as string,
			[...expression.common, ...second.settings],
			'lf-compact-bergen',
		);
		const following = followingItems(items, 1, expected.length, Number(pairedWith), 'the node');
		expectSameItems(following, expected, 'the items of lf-compact-bergen');
	},
);
