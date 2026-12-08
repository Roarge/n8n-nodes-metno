// Step definitions for test/acceptance/ROA-96/sample.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectBodiesStored,
	expectBodyKept,
	expectIfModifiedSince,
	expectRequestCount,
	expectSample,
	notModifiedOr,
	recorded,
	TriggerSession,
} from './harness.mts';

interface State {
	roa96?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa96, 'the scenario has no trigger').toBeDefined();
	return state.roa96 as TriggerSession;
}

After(async (state: State) => {
	state.roa96?.end();
});

// The trigger and the clock

Given(/^a MET Norway Weather Alert Trigger with (.+?) and an empty store$/, (state: State, settings: string) => {
	state.roa96?.end();
	state.roa96 = new TriggerSession(settings);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

// What MET answers

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recorded(file));
});

Given(
	/^MET answers a request with If-Modified-Since with a 304, and any other request with the recorded response (\S+)$/,
	(state: State, file: string) => {
		sessionOf(state).answerWith(notModifiedOr(file));
	},
);

// Runs

When('the trigger runs in manual mode', async (state: State) => {
	await sessionOf(state).manual();
});

When(
	/^n8n polls the trigger with County 01 to 20, every 10 minutes from (\S+), and MET answers each with the recorded response (\S+)$/,
	async (state: State, from: string, file: string) => {
		await sessionOf(state).pollEveryCounty(from, file);
	},
);

// Requests

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 1);
});

Then('no request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 0);
});

Then('the request carries no If-Modified-Since', (state: State) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), undefined);
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

// What a manual run returns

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
