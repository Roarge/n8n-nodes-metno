// Step definitions for test/acceptance/ROA-89/next-allowed.feature. See README.md in this directory.
// Every step of the feature file is defined here. The node or the trigger runs through the scenario
// of harness.mts. "MET answers with" sets the answer of the runs that follow, and a run that fails
// is recorded, so the steps after it read the outcome.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectIfModifiedSince,
	expectInputError,
	expectItems,
	expectNewItems,
	expectNoItem,
	expectRaisedNothing,
	expectRequestCount,
	expectSampleItem,
	expectStoredItems,
	Roa89Scenario,
	type Outcome,
} from './harness.mts';

// Real time a step may take.
const stepTimeoutMs = 30_000;

interface State {
	roa89?: Roa89Scenario;
	config: { stepTimeout: number };
}

function scenarioOf(state: State): Roa89Scenario {
	state.config.stepTimeout = stepTimeoutMs;
	state.roa89 ??= new Roa89Scenario();
	return state.roa89;
}

function lastRun(state: State): Outcome {
	expect(state.roa89, 'the scenario has a node or a trigger').toBeDefined();
	return (state.roa89 as Roa89Scenario).lastRun();
}

After(async (state: State) => {
	state.roa89?.end();
});

// The node or the trigger, and its history

Given(/^an? (Forecast|Weather Alert) node with an empty store$/, (state: State, kind: string) => {
	scenarioOf(state).useNode(kind);
});

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	scenarioOf(state).useTrigger(settings);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await scenarioOf(state).earlierPoll(instant, file);
});

Given(/^the clock reads ([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)$/, (state: State, instant: string) => {
	scenarioOf(state).setClock(instant);
});

// What MET answers

Given(/^MET answers with the recorded response (test\/fixtures\/\S+\.json)$/, (state: State, file: string) => {
	scenarioOf(state).answerRecorded(file);
});

Given(
	/^MET answers with (a 204 that expires in 20 minutes|a 204 that expires in 1 minute|a 204|a 304)$/,
	(state: State, name: string) => {
		scenarioOf(state).answerDescribed(name);
	},
);

// Runs

When('the node runs', async (state: State) => {
	await scenarioOf(state).runNode();
});

When('n8n polls the trigger', async (state: State) => {
	await scenarioOf(state).poll();
});

When('the trigger runs in manual mode', async (state: State) => {
	await scenarioOf(state).manual();
});

// Requests

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(lastRun(state), 1);
});

Then(/^exactly one request is sent, with If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(state), value);
});

Then('exactly one request is sent, with no If-Modified-Since', (state: State) => {
	expectIfModifiedSince(lastRun(state), undefined);
});

Then('no request is sent', (state: State) => {
	expectRequestCount(lastRun(state), 0);
});

// Errors

Then(/^the (?:poll|run) raises nothing$/, (state: State) => {
	expectRaisedNothing(lastRun(state));
});

Then(/^the run raises an input error whose message is "([^"]*)"$/, (state: State, message: string) => {
	expectInputError(lastRun(state), message);
});

// What the node gives

Then('it gives no items', (state: State) => {
	expectItems(lastRun(state), 0);
});

Then(/^it gives (\d+) items$/, (state: State, count: string) => {
	expectItems(lastRun(state), Number(count));
});

Then(/^it gives (\d+) items, each with source\.fromStore true$/, (state: State, count: string) => {
	expectStoredItems(lastRun(state), Number(count));
});

Then(
	/^it gives (\d+) items, each with source\.fromStore true and source\.lastModified "([^"]*)"$/,
	(state: State, count: string, lastModified: string) => {
		expectStoredItems(lastRun(state), Number(count), lastModified);
	},
);

// What the trigger gives

Then('the trigger emits nothing', (state: State) => {
	expectNoItem(lastRun(state));
});

Then('it returns no item', (state: State) => {
	expectNoItem(lastRun(state));
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (test\/fixtures\/\S+\.json)$/,
	(state: State, count: string, earlier: string) => {
		const scenario = scenarioOf(state);
		const later = scenario.trigger?.answerFile;
		expect(later, 'the answer of the poll is a recorded file').toBeDefined();
		expectNewItems(lastRun(state), Number(count), later as string, earlier);
	},
);

Then(/^it returns 1 item with id "([^"]*)" and sample true$/, (state: State, id: string) => {
	expectSampleItem(lastRun(state), id, false);
});

Then(/^it returns 1 item with id "([^"]*)", sample true and source\.fromStore true$/, (state: State, id: string) => {
	expectSampleItem(lastRun(state), id, true);
});
