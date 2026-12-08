// Step definitions for test/acceptance/ROA-75/operations.feature (R-UI-01, R-AL-01, R-SM-01). See
// README.md in this directory. Every step of the feature is defined here, so a definition of the
// same text in a shared directory does not run for these scenarios. Nothing here reaches the
// network.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import type { NodeProperty } from '../ROA-11/package-loader.mts';
import {
	expectOption,
	expectRecordedRequest,
	expectSameNames,
	operationParameter,
	outputItems,
	parseSettings,
	recordedAnswer,
	runNode,
	shownParameters,
	type Answer,
	type RunResult,
	type Setting,
} from './harness.mts';

interface Roa75 {
	resource?: string;
	operation?: string;
	settings: Setting[];
	answer?: Answer;
	operationParameter?: NodeProperty;
	shown?: string[];
	result?: RunResult;
}

interface State {
	roa75?: Roa75;
}

function roa75Of(state: State): Roa75 {
	state.roa75 ??= { settings: [] };
	return state.roa75;
}

function resourceOf(state: State): string {
	const resource = roa75Of(state).resource;
	expect(resource, 'the Resource of the node').toBeDefined();
	return resource as string;
}

function operationParameterOf(state: State): NodeProperty {
	const found = roa75Of(state).operationParameter;
	expect(found, 'the Operation parameter has not been read').toBeDefined();
	return found as NodeProperty;
}

function resultOf(state: State): RunResult {
	const result = roa75Of(state).result;
	expect(result, 'the node has not run').toBeDefined();
	return result as RunResult;
}

// Setup

Given(/^a MET Norway Weather node with Resource "([^"]*)"$/, (state: State, resource: string) => {
	roa75Of(state).resource = resource;
});

Given(
	/^a MET Norway Weather node with Resource "([^"]*)" and Operation "([^"]*)"$/,
	(state: State, resource: string, operation: string) => {
		const roa75 = roa75Of(state);
		roa75.resource = resource;
		roa75.operation = operation;
	},
);

Given(
	/^a MET Norway Weather node with Resource "([^"]*)", Operation "([^"]*)", Output "Simplified" and (.+)$/,
	(state: State, resource: string, operation: string, settings: string) => {
		const roa75 = roa75Of(state);
		roa75.resource = resource;
		roa75.operation = operation;
		roa75.settings = parseSettings(settings);
	},
);

Given(/^MET answers with (\S+)$/, (state: State, file: string) => {
	roa75Of(state).answer = recordedAnswer(file);
});

// Actions

When(/^the options of its Operation parameter are read$/, async (state: State) => {
	roa75Of(state).operationParameter = await operationParameter(resourceOf(state));
});

When(/^its Operation parameter is read$/, async (state: State) => {
	roa75Of(state).operationParameter = await operationParameter(resourceOf(state));
});

When(/^the parameters it shows are listed, leaving out Resource and Operation$/, async (state: State) => {
	const roa75 = roa75Of(state);
	expect(roa75.operation, 'the Operation of the node').toBeDefined();
	roa75.shown = await shownParameters(resourceOf(state), roa75.operation as string);
});

When(/^the node runs for one input item$/, async (state: State) => {
	const roa75 = roa75Of(state);
	expect(roa75.operation, 'the Operation of the node').toBeDefined();
	expect(roa75.answer, 'the answer of MET').toBeDefined();
	roa75.result = await runNode(resourceOf(state), roa75.operation as string, roa75.settings, roa75.answer as Answer);
});

// Outcomes

Then(
	/^it offers the option "([^"]*)" with value "([^"]*)" and action "([^"]*)"$/,
	(state: State, name: string, value: string, action: string) => {
		expectOption(operationParameterOf(state), name, value, action, `Resource ${resourceOf(state)}`);
	},
);

Then(/^its default is "([^"]*)"$/, (state: State, value: string) => {
	expect(operationParameterOf(state).default, `the default Operation of ${resourceOf(state)}`).toBe(value);
});

Then(/^they are exactly (.+), in any order$/, (state: State, list: string) => {
	const shown = roa75Of(state).shown;
	expect(shown, 'the parameters have not been listed').toBeDefined();
	expectSameNames(shown as string[], list, `${resourceOf(state)} ${String(roa75Of(state).operation)}`);
});

Then(
	/^exactly one request is sent, with the path and query that (\S+) was recorded for$/,
	(state: State, file: string) => {
		expectRecordedRequest(resultOf(state).sent, file, `${resourceOf(state)} ${String(roa75Of(state).operation)}`);
	},
);

Then(/^the node outputs (\d+) items$/, (state: State, count: string) => {
	const label = `${resourceOf(state)} ${String(roa75Of(state).operation)}`;
	expect(outputItems(resultOf(state), label).length, `${label}: items`).toBe(Number(count));
});
