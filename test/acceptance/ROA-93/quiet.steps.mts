// Step definitions for test/acceptance/ROA-93/quiet.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectApiError,
	expectEmitsNothing,
	expectIfModifiedSince,
	expectInputError,
	expectNewItems,
	expectNoFailure,
	expectRequestCount,
	expectRequestFor,
	expectSample,
	failing,
	recorded,
	TriggerSession,
} from './harness.mts';

interface State {
	roa93?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa93, 'the scenario has no trigger').toBeDefined();
	return state.roa93 as TriggerSession;
}

After(async (state: State) => {
	state.roa93?.end();
});

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+?)(?: and an empty store)?$/, (state: State, settings: string) => {
	state.roa93?.end();
	state.roa93 = new TriggerSession(settings);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await sessionOf(state).earlierPoll(instant, file);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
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

// Requests

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 1);
});

Then('exactly one request is sent, with no If-Modified-Since', (state: State) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), undefined);
});

Then(/^exactly one request is sent, with If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

Then(/^exactly one request is sent, for (\S+)$/, (state: State, pathAndQuery: string) => {
	expectRequestFor(sessionOf(state).lastRun(), pathAndQuery);
});

Then('no request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 0);
});

// Errors

Then(
	/^the (?:run|poll) raises the API error "([^"]*)" with failure cause (\S+)$/,
	(state: State, message: string, cause: string) => {
		expectApiError(sessionOf(state).lastRun(), message, cause);
	},
);

Then(/^the run raises an input error whose message is "([^"]*)"$/, (state: State, message: string) => {
	expectInputError(sessionOf(state).lastRun(), message);
});

Then('the poll raises nothing', (state: State) => {
	expectNoFailure(sessionOf(state).lastRun());
});

// What the trigger emits and returns

Then('the trigger emits nothing', (state: State) => {
	expectEmitsNothing(sessionOf(state).lastRun());
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		const session = sessionOf(state);
		expect(session.answerFile, 'the answer of the poll is a recorded file').toBeDefined();
		expectNewItems(session.lastRun(), Number(count), session.answerFile as string, earlier);
	},
);

Then(/^it returns 1 item with id "([^"]*)" and sample true$/, (state: State, id: string) => {
	expectSample(sessionOf(state).lastRun(), id);
});

Then(
	/^it returns 1 item with id "([^"]*)", sample true and source\.fromStore (true|false)$/,
	(state: State, id: string, fromStore: string) => {
		expectSample(sessionOf(state).lastRun(), id, fromStore === 'true');
	},
);
