// Step definitions for test/acceptance/ROA-79/feeds.feature. See README.md in this directory.
// Every step of the feature file is defined here. The trigger runs through harness.mts.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	described,
	expectAddressAndQuery,
	expectEmittedCount,
	expectIdsOf,
	expectIfModifiedSince,
	expectNewItems,
	expectNothing,
	expectRequestCount,
	headerPairs,
	recorded,
	recordedWithStatus,
	TriggerSession,
} from './harness.mts';

interface State {
	roa79?: TriggerSession;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa79, 'the scenario has no trigger').toBeDefined();
	return state.roa79 as TriggerSession;
}

After(async (state: State) => {
	state.roa79?.end();
});

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	state.roa79?.end();
	state.roa79 = new TriggerSession(settings);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await sessionOf(state).earlierPoll(instant, file);
});

Given(
	/^its (.+?) was then changed (?:back )?to "([^"]*)", and its static data was kept$/,
	(state: State, displayName: string, value: string) => {
		sessionOf(state).change(displayName, value);
	},
);

Given(
	/^its (.+?) was then changed to "([^"]*)", its static data was kept, and its poll at (\S+) was answered with (\S+)$/,
	async (state: State, displayName: string, value: string, instant: string, file: string) => {
		const session = sessionOf(state);
		session.change(displayName, value);
		await session.earlierPoll(instant, file);
	},
);

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

// What MET answers

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recorded(file), file);
});

Given(
	/^MET answers with status (\d+), content type "([^"]*)", (.+) and the body of (\S+)$/,
	(state: State, status: string, contentType: string, headers: string, file: string) => {
		sessionOf(state).answerWith(described(Number(status), contentType, headerPairs(headers), file), file);
	},
);

Given(
	/^MET answers with status (\d+) and the body and the other headers of (\S+) and its \.meta\.json, with Last-Modified "([^"]*)"$/,
	(state: State, status: string, file: string, lastModified: string) => {
		sessionOf(state).answerWith(recordedWithStatus(file, Number(status), lastModified), file);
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

Then('no request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 0);
});

Then(
	/^exactly one request is sent, to "([^"]*)" with the query (.+)$/,
	(state: State, address: string, query: string) => {
		expectAddressAndQuery(sessionOf(state).lastRun(), address, query);
	},
);

Then(/^exactly one request is sent, with the query (.+)$/, (state: State, query: string) => {
	expectAddressAndQuery(sessionOf(state).lastRun(), undefined, query);
});

Then(/^exactly one request is sent, carrying If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

Then('the request carries no If-Modified-Since header', (state: State) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), undefined);
});

Then(/^the request carries If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(sessionOf(state).lastRun(), value);
});

// What the trigger emits

Then(/^the trigger emits (\d+) items$/, (state: State, count: string) => {
	expectEmittedCount(sessionOf(state).lastRun(), Number(count));
});

Then('their ids are none', (state: State) => {
	expectNothing(sessionOf(state).lastRun());
});

Then(/^their ids are exactly the ids of (\S+)$/, (state: State, file: string) => {
	expectIdsOf(sessionOf(state).lastRun(), file);
});

Then('the trigger emits nothing and raises nothing', (state: State) => {
	expectNothing(sessionOf(state).lastRun());
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		const session = sessionOf(state);
		expect(session.answerFile, 'the answer of the poll is a recorded file').toBeDefined();
		expectNewItems(session.lastRun(), Number(count), session.answerFile as string, earlier);
	},
);
