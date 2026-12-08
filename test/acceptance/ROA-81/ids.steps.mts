// Step definitions for test/acceptance/ROA-81/ids.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	described,
	describedText,
	emptyWith,
	expectIfModifiedSince,
	expectItemsInAndNotIn,
	expectNothing,
	expectRequestCount,
	headerPairs,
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

Given(/^MET answers with status (\d+), an empty body, (.+)$/, (state: State, status: string, headers: string) => {
	sessionOf(state).answerWith(emptyWith(Number(status), headerPairs(headers)));
});

Given(
	/^MET answers with status (\d+), content type "([^"]*)", (.+) and the body of (\S+)$/,
	(state: State, status: string, contentType: string, headers: string, file: string) => {
		sessionOf(state).answerWith(described(Number(status), contentType, headerPairs(headers), file), file);
	},
);

Given(
	/^MET answers with status (\d+), content type "([^"]*)", (.+) and the body (?!of )(.+)$/,
	(state: State, status: string, contentType: string, headers: string, text: string) => {
		sessionOf(state).answerWith(describedText(Number(status), contentType, headerPairs(headers), text));
	},
);

// Polls

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

// Requests

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 1);
});

Then(/^exactly one request is sent, carrying If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

// What the trigger emits

Then('the trigger emits nothing and raises nothing', (state: State) => {
	expectNothing(sessionOf(state).lastRun());
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are in (\S+) and not in (\S+)$/,
	(state: State, count: string, inFile: string, notInFile: string) => {
		expectItemsInAndNotIn(sessionOf(state).lastRun(), Number(count), inFile, notInFile);
	},
);
