// Step definitions for test/acceptance/ROA-74/undecodable.feature (R-ER-09, R-ER-11). See README.md
// in this directory. Every step of the feature is defined here, so a definition of the same text in
// a shared directory does not run for these scenarios. The node is run by harness.mts. Nothing here
// reaches the network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	describedAnswer,
	englishItems,
	englishSettings,
	expectOneRequestPerItem,
	expectSimplified,
	expectUnreadableItemFirst,
	expectUnreadableStop,
	marineSettings,
	outputItems,
	recordedAnswer,
	runNode,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa74 {
	continueOnFail?: boolean;
	items: Setting[][];
	answers: Answer[];
	result?: RunResult;
}

interface State {
	roa74?: Roa74;
}

function roa74Of(state: State): Roa74 {
	state.roa74 ??= { items: [], answers: [] };
	return state.roa74;
}

function resultOf(state: State): RunResult {
	const result = roa74Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

async function run(state: State, inputItems: number): Promise<void> {
	const roa74 = roa74Of(state);
	expect(roa74.continueOnFail, 'Continue On Fail is set').toBeDefined();
	expect(roa74.items.length, 'input items').toBe(inputItems);
	expect(roa74.answers.length, 'answers given').toBe(inputItems);
	roa74.result = await runNode({
		items: roa74.items,
		answers: roa74.answers,
		continueOnFail: roa74.continueOnFail as boolean,
	});
}

// Setup

Given(/^Continue On Fail (on|off)$/, (state: State, setting: string) => {
	roa74Of(state).continueOnFail = setting === 'on';
});

Given(
	/^a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en" and Geographic Domain "marine"$/,
	(state: State) => {
		roa74Of(state).items = [[...marineSettings]];
	},
);

Given(/^a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"$/, (state: State) => {
	roa74Of(state);
});

Given(
	/^two input items, the first with Language "en" and Geographic Domain "marine", and the second with Language "en" alone$/,
	(state: State) => {
		roa74Of(state).items = [[...marineSettings], [...englishSettings]];
	},
);

Given(
	/^MET answers with status (\d+), content-type "([^"]+)", content-encoding "([^"]+)" and the (corrupt gzip|gzip cut off|corrupt deflate) body$/,
	(state: State, status: string, contentType: string, encoding: string, body: string) => {
		roa74Of(state).answers = [describedAnswer(Number(status), contentType, encoding, body)];
	},
);

Given(
	/^MET answers the request of the first item with status (\d+), content-type "([^"]+)", content-encoding "([^"]+)" and the (corrupt gzip|gzip cut off|corrupt deflate) body$/,
	(state: State, status: string, contentType: string, encoding: string, body: string) => {
		roa74Of(state).answers[0] = describedAnswer(Number(status), contentType, encoding, body);
	},
);

Given(
	/^MET answers the request of the second item with (test\/fixtures\/metalerts\/ma-current-en\.json)$/,
	(state: State, file: string) => {
		roa74Of(state).answers[1] = recordedAnswer(file);
	},
);

// Running

When(/^the node runs for one input item$/, async (state: State) => {
	await run(state, 1);
});

When(/^the node runs$/, async (state: State) => {
	await run(state, 2);
});

// Requests

Then(/^exactly one request is sent$/, (state: State) => {
	expect(resultOf(state).sent.length, 'requests sent').toBe(1);
});

Then(/^exactly two requests are sent, one for each input item$/, (state: State) => {
	expectOneRequestPerItem(resultOf(state), 'the node');
});

// Outcome

Then(/^the node stops with the unreadable answer$/, (state: State) => {
	expectUnreadableStop(resultOf(state), 'the node');
});

Then(
	/^the first output item is exactly \{"error": "MET Norway sent a response that could not be read"\}, paired with input item 0$/,
	(state: State) => {
		expectUnreadableItemFirst(outputItems(resultOf(state)), 'the node');
	},
);

Then(
	/^the remaining output items are the simplified items of ma-current-en\.json, each paired with input item 1$/,
	async (state: State) => {
		const items = outputItems(resultOf(state));
		expectSimplified(items.slice(1), await englishItems(), 1, 'the remaining output items');
	},
);
