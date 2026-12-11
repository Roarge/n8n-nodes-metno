// Step definitions for test/acceptance/ROA-95/sample-use.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectApiError,
	expectBodiesStored,
	expectBodyKept,
	expectEmitsNothing,
	expectOneRequest,
	expectRequestCount,
	expectSample,
	failing,
	pollCounties,
	recorded,
	setCounty,
	TriggerSession,
} from './harness.mts';

interface State {
	roa95?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa95, 'the scenario has no trigger').toBeDefined();
	return state.roa95 as TriggerSession;
}

After(async (state: State) => {
	state.roa95?.end();
});

// The trigger and its settings

Given(/^a MET Norway Weather Alert Trigger with (.+?) and an empty store$/, (state: State, settings: string) => {
	state.roa95?.end();
	state.roa95 = new TriggerSession(settings);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

Given(/^County is "([^"]*)"$/, (state: State, county: string) => {
	setCounty(sessionOf(state), county);
});

// What MET answers

Given(/^MET answers with a (\d+)$/, (state: State, status: string) => {
	sessionOf(state).answerWith(failing(Number(status)));
});

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recorded(file), file);
});

// Runs

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

When('the trigger runs in manual mode', async (state: State) => {
	await sessionOf(state).manual();
});

When(
	/^n8n polls the trigger with County (\d{2}) to (\d{2}), every 10 minutes from (\S+), and MET answers each with the recorded response (\S+)$/,
	async (state: State, first: string, last: string, from: string, file: string) => {
		await pollCounties(sessionOf(state), Number(first), Number(last), from, file);
	},
);

// Requests

Then('exactly one request is sent', (state: State) => {
	expectOneRequest(sessionOf(state));
});

Then('no request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 0);
});

// Errors

Then(
	/^the poll raises the API error "([^"]*)" with failure cause (\S+)$/,
	(state: State, message: string, cause: string) => {
		expectApiError(sessionOf(state).lastRun(), message, cause);
	},
);

// What the trigger emits and returns

Then('the trigger emits nothing', (state: State) => {
	expectEmitsNothing(sessionOf(state).lastRun());
});

Then(/^it returns 1 item with id "([^"]*)" and sample true$/, (state: State, id: string) => {
	expectSample(sessionOf(state).lastRun(), id);
});

Then(
	/^it returns 1 item with id "([^"]*)", sample true and source\.fromStore (true|false)$/,
	(state: State, id: string, fromStore: string) => {
		expectSample(sessionOf(state).lastRun(), id, fromStore === 'true');
	},
);

// The store

Then(/^(\d+) bodies are stored$/, (state: State, count: string) => {
	expectBodiesStored(sessionOf(state), Number(count));
});

Then(/^the store keeps the body of (\S+)$/, (state: State, pathAndQuery: string) => {
	expectBodyKept(sessionOf(state), pathAndQuery, true);
});

Then(/^the store does not keep the body of (\S+)$/, (state: State, pathAndQuery: string) => {
	expectBodyKept(sessionOf(state), pathAndQuery, false);
});
