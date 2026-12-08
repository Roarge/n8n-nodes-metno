// Step definitions for test/acceptance/ROA-80/answers.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import { recordedAnswer } from '../ROA-34/harness.mts';
import {
	described,
	expectIfModifiedSince,
	expectNewItems,
	expectNothingAfterError,
	expectRaised,
	expectRequestCount,
	expectSample,
	TriggerSession,
} from './harness.mts';

interface State {
	roa80?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa80, 'the scenario has no trigger').toBeDefined();
	return state.roa80 as TriggerSession;
}

After(async (state: State) => {
	state.roa80?.end();
});

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	state.roa80?.end();
	state.roa80 = new TriggerSession(settings);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await sessionOf(state).earlierPoll(instant, file);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

// What MET answers

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recordedAnswer(file), file);
});

Given(
	/^MET answers with (an HTML page|a redirect to the documentation|a body that is not JSON)$/,
	(state: State, name: string) => {
		sessionOf(state).answerWith(described(name));
	},
);

// Runs

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

When(/^the trigger runs in manual mode(?: again)?$/, async (state: State) => {
	await sessionOf(state).manual();
});

// Requests

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 1);
});

Then('exactly one request is sent, with no If-Modified-Since header', (state: State) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), undefined);
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

// Errors

Then(
	/^the (?:poll|run) raises (an input error|an API error) with message "([^"]*)" and failure cause (\S+)$/,
	(state: State, kind: string, message: string, cause: string) => {
		expectRaised(sessionOf(state).lastRun(), kind, message, cause);
	},
);

// What the trigger gives

Then('the trigger emits nothing', (state: State) => {
	expectNothingAfterError(sessionOf(state).lastRun());
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		const session = sessionOf(state);
		expect(session.answerFile, 'the answer of the poll is a recorded file').toBeDefined();
		expectNewItems(session.lastRun(), Number(count), session.answerFile as string, earlier);
	},
);

Then(
	/^it returns (\d+) items? with id "([^"]*)", sample (true|false) and source\.fromStore (true|false)$/,
	(state: State, count: string, id: string, sample: string, fromStore: string) => {
		expectSample(sessionOf(state).lastRun(), Number(count), id, sample === 'true', fromStore === 'true');
	},
);
