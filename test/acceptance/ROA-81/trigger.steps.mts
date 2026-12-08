// Step definitions for test/acceptance/ROA-81/trigger.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	described,
	expectIfModifiedSince,
	expectNewItems,
	expectNothing,
	headerPairs,
	notModified,
	TriggerSession,
} from './harness.mts';

interface State {
	roa81?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa81, 'the scenario has no trigger').toBeDefined();
	return state.roa81 as TriggerSession;
}

After(async (state: State) => {
	state.roa81?.end();
});

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	state.roa81?.end();
	state.roa81 = new TriggerSession(settings);
});

Given(/^its (?:first )?poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await sessionOf(state).earlierPoll(instant, file);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

// What MET answers

Given(
	/^MET answers with status 304, an empty body, Date "([^"]*)" and Expires "([^"]*)"$/,
	(state: State, date: string, expires: string) => {
		sessionOf(state).answerWith(notModified(date, expires));
	},
);

Given(
	/^MET answers with status (\d+), content type "([^"]*)", (.+) and the body of (\S+)$/,
	(state: State, status: string, contentType: string, headers: string, file: string) => {
		sessionOf(state).answerWith(described(Number(status), contentType, headerPairs(headers), file), file);
	},
);

// Polls

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

// What is sent and emitted

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

Then('the trigger emits nothing and raises nothing', (state: State) => {
	expectNothing(sessionOf(state).lastRun());
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are in (\S+) and not in (\S+)$/,
	(state: State, count: string, later: string, earlier: string) => {
		expectNewItems(sessionOf(state).lastRun(), Number(count), later, earlier);
	},
);
