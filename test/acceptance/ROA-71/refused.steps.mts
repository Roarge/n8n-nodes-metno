// Step definitions for test/acceptance/ROA-71/refused.feature (R-ER-11, R-AL-01, R-AL-02, R-AL-03,
// R-AL-11). See README.md in this directory. Every step of the feature is defined here, so a
// definition of the same text in a shared directory does not run for these scenarios. The node is
// run by harness.mts. Nothing here reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	comparable,
	expectRecordedRequest,
	expectSimplified,
	inputError,
	marineFixture,
	outputItems,
	pairedIndex,
	parameterDescription,
	parseInput,
	recordedAnswer,
	refusalOf,
	runNode,
	simplifiedItemsOf,
	splitUrl,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa71 {
	continueOnFail: boolean;
	resource: string;
	operation: string;
	items: Setting[][];
	answers: Answer[];
	answerFile?: string;
	description?: unknown;
	result?: RunResult;
}

interface State {
	roa71?: Roa71;
}

function roa71Of(state: State): Roa71 {
	state.roa71 ??= {
		continueOnFail: false,
		resource: 'Weather Alert',
		operation: 'Get Many',
		items: [[]],
		answers: [],
	};
	return state.roa71;
}

function resultOf(state: State): RunResult {
	const result = roa71Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(state: State): Promise<void> {
	const roa71 = roa71Of(state);
	roa71.result = await runNode({
		resource: roa71.resource,
		operation: roa71.operation,
		items: roa71.items,
		answers: roa71.answers,
		continueOnFail: roa71.continueOnFail,
	});
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa71Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "([^"]+)" and Operation "([^"]+)"$/,
	(state: State, resource: string, operation: string) => {
		const roa71 = roa71Of(state);
		roa71.resource = resource;
		roa71.operation = operation;
	},
);

Given(
	/^two input items, the first with (.+) and the second with (.+)$/,
	(state: State, refused: string, good: string) => {
		roa71Of(state).items = [parseInput(refused), parseInput(good)];
	},
);

Given(/^MET answers the request of the second item with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa71 = roa71Of(state);
	roa71.answerFile = file;
	roa71.answers = [recordedAnswer(file)];
});

Given(
	/^Weather Alert Get Many with Language "en" and Geographic Domain "marine"$/,
	(state: State) => {
		const roa71 = roa71Of(state);
		roa71.items = [[['Language', 'en'], ['Geographic Domain', 'marine']]];
	},
);

Given(
	/^(County|Event|Incident Name|Latitude and Longitude, both) set to an expression that resolves to null$/,
	(state: State, filter: string) => {
		const item = roa71Of(state).items[0] as Setting[];
		if (filter === 'Latitude and Longitude, both') {
			item.push(['Latitude', null], ['Longitude', null]);
		} else {
			item.push([filter, null]);
		}
	},
);

Given(/^MET answers with (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	const roa71 = roa71Of(state);
	roa71.answerFile = file;
	roa71.answers = [recordedAnswer(file)];
});

Given(
	/^Weather Alert Get Many with Language "en", Latitude 60\.3913 and Longitude set to an expression that resolves to null$/,
	(state: State) => {
		roa71Of(state).items = [[['Language', 'en'], ['Latitude', '60.3913'], ['Longitude', null]]];
	},
);

Given(/^Weather Alert Get Many$/, (state: State) => {
	roa71Of(state);
});

// Running

When(/^the node runs$/, async (state: State) => {
	expect(roa71Of(state).items.length, 'input items').toBe(2);
	await run(state);
});

When(/^the node runs for one input item$/, async (state: State) => {
	expect(roa71Of(state).items.length, 'input items').toBe(1);
	await run(state);
});

When(/^the description of the County parameter is read$/, async (state: State) => {
	const roa71 = roa71Of(state);
	roa71.description = await parameterDescription(roa71.resource, roa71.operation, 'County');
});

// Requests

Then(/^exactly one request is sent, for the second input item$/, (state: State) => {
	const roa71 = roa71Of(state);
	const result = resultOf(state);
	expect(result.sent.length, 'requests sent').toBe(1);
	expectRecordedRequest(result.sent[0], roa71.answerFile as string, 'the request of the second input item');
});

Then(/^no request is sent$/, (state: State) => {
	expect(resultOf(state).sent, 'requests sent').toStrictEqual([]);
});

Then(/^exactly one request is sent$/, (state: State) => {
	expect(resultOf(state).sent.length, 'requests sent').toBe(1);
});

Then(/^its query holds exactly lang=en and geographicDomain=marine, in any order$/, (state: State) => {
	const url = resultOf(state).sent[0] as string;
	expect(url.split('?')[0], 'the request path').toBe('https://api.met.no/weatherapi/metalerts/2.0/current.json');
	expect(splitUrl(url).query, 'the query').toStrictEqual(['geographicDomain=marine', 'lang=en']);
});

// Output

Then(
	/^the first output item is exactly \{"error": m\}, paired with input item 0, where m is the message of the input error the node gives for the first item with Continue On Fail off$/,
	async (state: State) => {
		const roa71 = roa71Of(state);
		const items = outputItems(resultOf(state));
		expect(items.length, 'output items').toBeGreaterThan(0);
		const message = await refusalOf(roa71.resource, roa71.operation, roa71.items[0] as Setting[]);
		expect(items[0]?.json, 'the first output item').toStrictEqual({ error: message });
		expect(pairedIndex(items[0] as never), 'the first output item is paired with').toBe(0);
	},
);

Then(
	/^the remaining output items are the simplified items of (test\/fixtures\/\S+\.json), each paired with input item 1$/,
	async (state: State, file: string) => {
		const roa71 = roa71Of(state);
		const items = outputItems(resultOf(state));
		const expected = await simplifiedItemsOf(roa71.resource, roa71.operation, roa71.items[1] as Setting[], file);
		expectSimplified(items.slice(1), expected, 1, 'the remaining output items');
	},
);

Then(
	/^the node outputs the simplified items of ma-current-en-marine\.json and does not fail$/,
	async (state: State) => {
		const items = outputItems(resultOf(state));
		const expected = await simplifiedItemsOf(
			'Weather Alert',
			'Get Many',
			[['Language', 'en'], ['Geographic Domain', 'marine']],
			marineFixture,
		);
		expect(items.map(comparable), 'the output items').toStrictEqual(expected.map(comparable));
	},
);

// Failures

Then(/^the node stops with the input error for the first item$/, async (state: State) => {
	const roa71 = roa71Of(state);
	const error = inputError(resultOf(state), 'the node');
	const message = await refusalOf(roa71.resource, roa71.operation, roa71.items[0] as Setting[]);
	expect(error.message, 'the message').toBe(message);
});

Then(
	/^the item fails with the same input error and message as for Latitude 60\.3913 with Longitude left empty$/,
	async (state: State) => {
		const error = inputError(resultOf(state), 'the node');
		const halfPoint = await runNode({
			resource: 'Weather Alert',
			operation: 'Get Many',
			items: [[['Language', 'en'], ['Latitude', '60.3913']]],
			answers: [],
			continueOnFail: false,
		});
		expect(halfPoint.sent.length, 'requests sent for Latitude 60.3913 with Longitude left empty').toBe(0);
		const expected = inputError(halfPoint, 'Latitude 60.3913 with Longitude left empty');
		expect(error.constructor, 'the kind of error').toBe(expected.constructor);
		expect(error.message, 'the message').toBe(expected.message);
	},
);

// Description

Then(/^it contains "(.*)"$/, (state: State, text: string) => {
	expect(roa71Of(state).description, 'the County description').toContain(text);
});
