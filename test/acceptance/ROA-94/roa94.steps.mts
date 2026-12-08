// Step definitions for test/acceptance/ROA-94/examples.feature (R-OUT-11, R-AL-10, R-CA-02,
// R-CA-05, R-CA-06). See README.md in this directory. Every step of the feature is defined here, so
// a definition of the same text in a shared directory does not run for these scenarios. Nothing
// here reaches the network.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	ExamplesNode,
	expectFirstGeometry,
	expectFromStore,
	expectGeometries,
	expectNoField,
	expectOneGet,
	expectOnePerFeature,
	expectQuery,
	expectRequestCount,
	expectSameNames,
	restoreClock,
	setClock,
	shownParameter,
	shownParameters,
} from './harness.mts';

interface Roa94 {
	// Criterion 1: the node's Resource, Operation and Output, and what was read from it.
	resource?: string;
	operation?: string;
	output?: string;
	shown?: string[];
	// Criteria 2 and 3: the node that runs.
	node: ExamplesNode;
	fakeClock: boolean;
}

interface State {
	roa94?: Roa94;
}

function roa94Of(state: State): Roa94 {
	state.roa94 ??= { node: new ExamplesNode(), fakeClock: false };
	return state.roa94;
}

function answerFileOf(roa94: Roa94): string {
	expect(roa94.node.answerFile, 'the answer is a recorded file').toBeDefined();
	return roa94.node.answerFile as string;
}

After(async (state: State) => {
	if (state.roa94?.fakeClock === true) {
		restoreClock();
		state.roa94.fakeClock = false;
	}
});

// Criterion 1

Given(
	/^a MET Norway Weather node with Resource "([^"]*)", Operation "([^"]*)" and Output "([^"]*)"$/,
	(state: State, resource: string, operation: string, output: string) => {
		const roa94 = roa94Of(state);
		roa94.resource = resource;
		roa94.operation = operation;
		roa94.output = output;
	},
);

function settingsOf(roa94: Roa94): [string, string, string] {
	expect(roa94.resource, 'the Resource of the node').toBeDefined();
	expect(roa94.operation, 'the Operation of the node').toBeDefined();
	expect(roa94.output, 'the Output of the node').toBeDefined();
	return [roa94.resource as string, roa94.operation as string, roa94.output as string];
}

When(/^the parameters it shows are listed, leaving out Resource and Operation$/, async (state: State) => {
	const roa94 = roa94Of(state);
	roa94.shown = await shownParameters(...settingsOf(roa94));
});

Then(/^they are exactly (.+), in any order$/, (state: State, list: string) => {
	const roa94 = roa94Of(state);
	expect(roa94.shown, 'the parameters have been listed').toBeDefined();
	expectSameNames(roa94.shown as string[], list, `Output ${String(roa94.output)}`);
});

Then(/^Include Geometry is a boolean whose default is false$/, async (state: State) => {
	const property = await shownParameter(...settingsOf(roa94Of(state)), 'Include Geometry');
	expect(property.type, 'the type of Include Geometry').toBe('boolean');
	expect(property.default, 'the default of Include Geometry').toBe(false);
});

Then(/^its name is "([^"]*)"$/, async (state: State, name: string) => {
	const property = await shownParameter(...settingsOf(roa94Of(state)), 'Include Geometry');
	expect(property.name, 'the name of Include Geometry').toBe(name);
});

Then(/^its description is "([^"]*)"$/, async (state: State, description: string) => {
	const property = await shownParameter(...settingsOf(roa94Of(state)), 'Include Geometry');
	expect(property.description, 'the description of Include Geometry').toBe(description);
});

// Criteria 2 and 3: the node and its answer

Given(
	/^the Weather Alert resource with operation Get Examples, Output Simplified and Include Geometry on$/,
	(state: State) => {
		const node = roa94Of(state).node;
		node.output = 'Simplified';
		node.includeGeometry = true;
	},
);

Given(/^the Weather Alert resource with operation Get Examples and Output Simplified$/, (state: State) => {
	roa94Of(state).node.output = 'Simplified';
});

Given(/^Language "([^"]*)"$/, (state: State, language: string) => {
	roa94Of(state).node.language = language;
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	const roa94 = roa94Of(state);
	setClock(instant);
	roa94.fakeClock = true;
});

Given(
	/^MET answers with the recorded response (\S+) \(status (\d+)\)$/,
	(state: State, file: string, status: string) => {
		const answer = roa94Of(state).node.answerWith(file);
		expect(answer.statusCode, `the recorded status of ${file}`).toBe(Number(status));
	},
);

When(/^Include Geometry is switched on$/, (state: State) => {
	roa94Of(state).node.includeGeometry = true;
});

When(/^the node runs for one input item$/, async (state: State) => {
	await roa94Of(state).node.run();
});

// Criteria 2 and 3: what is read

Then(/^it sends one GET request to "([^"]*)"$/, (state: State, address: string) => {
	expectOneGet(roa94Of(state).node.lastRun(), address);
});

Then(/^the query holds exactly ([^\s,]+)$/, (state: State, list: string) => {
	expectQuery(roa94Of(state).node.lastRun(), list);
});

Then(/^exactly one request is sent$/, (state: State) => {
	expectRequestCount(roa94Of(state).node.lastRun(), 1);
});

Then(/^no request is sent$/, (state: State) => {
	expectRequestCount(roa94Of(state).node.lastRun(), 0);
});

Then(/^it outputs (\d+) items, one per feature, in MET's order$/, (state: State, count: string) => {
	const roa94 = roa94Of(state);
	expectOnePerFeature(roa94.node.lastRun(), Number(count), answerFileOf(roa94));
});

Then(
	/^every one of the (\d+) items holds geometry deeply equal to the geometry of its feature$/,
	(state: State, count: string) => {
		const roa94 = roa94Of(state);
		expectGeometries(roa94.node.lastRun(), Number(count), answerFileOf(roa94));
	},
);

Then(
	/^the first item's geometry has type "([^"]*)" and its first position is (\[.*\])$/,
	(state: State, type: string, position: string) => {
		expectFirstGeometry(roa94Of(state).node.lastRun(), type, JSON.parse(position) as number[]);
	},
);

Then(/^no item has a field named (.+)$/, (state: State, list: string) => {
	expectNoField(roa94Of(state).node.lastRun(), list);
});

Then(/^every item holds source\.fromStore true$/, (state: State) => {
	expectFromStore(roa94Of(state).node.lastRun());
});
