// Step definitions for test/acceptance/ROA-83/source.feature (R-OUT-04, R-OUT-05, R-ER-10). See
// README.md in this directory. The trigger runs through the trigger session of harness.mts.
// Nothing here reaches the network.

import { After, Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectItemsIn,
	expectItemsNotIn,
	expectRequestCount,
	expectSample,
	expectSource,
	expectSources,
	itemsOf,
	recorded,
	recordedWithStatus,
	TriggerSession,
	type ExpectedSource,
} from './harness.mts';

interface State {
	roa83?: TriggerSession;
	// The recorded file of the answer MET was last given, when it has one.
	roa83File?: string;
}

function sessionOf(state: State): TriggerSession {
	expect(state.roa83, 'the scenario has a trigger').toBeDefined();
	return state.roa83 as TriggerSession;
}

After(async (state: State) => {
	state.roa83?.end();
});

// The trigger and its history

Given(/^a MET Norway Weather Alert Trigger with (.+)$/, (state: State, settings: string) => {
	state.roa83?.end();
	state.roa83 = new TriggerSession(settings);
});

Given(/^the clock reads (\S+)$/, (state: State, instant: string) => {
	sessionOf(state).setClock(instant);
});

Given(/^its first poll at (\S+) was answered with (\S+)$/, async (state: State, instant: string, file: string) => {
	await sessionOf(state).earlierPoll(instant, file);
});

// What MET answers

Given(/^MET answers with the recorded response (\S+)$/, (state: State, file: string) => {
	sessionOf(state).answerWith(recorded(file));
	state.roa83File = file;
});

Given(
	/^MET answers with status (\d+) and the body and the other headers of (\S+) and its \.meta\.json$/,
	(state: State, status: string, file: string) => {
		sessionOf(state).answerWith(recordedWithStatus(file, Number(status)));
		state.roa83File = file;
	},
);

// Runs

When('n8n polls the trigger', async (state: State) => {
	await sessionOf(state).poll();
});

When('the trigger runs in manual mode', async (state: State) => {
	await sessionOf(state).manual();
});

// What is sent and what comes out

Then('exactly one request is sent', (state: State) => {
	expectRequestCount(sessionOf(state).lastRun(), 1);
});

Then(
	/^the trigger emits exactly the (\d+) items whose ids are in (\S+)$/,
	(state: State, count: string, file: string) => {
		expectItemsIn(sessionOf(state).lastRun(), Number(count), file);
	},
);

Then(
	/^the trigger emits exactly the (\d+) items whose ids are not in (\S+)$/,
	(state: State, count: string, earlier: string) => {
		expect(state.roa83File, 'the answer of the poll is a recorded file').toBeDefined();
		expectItemsNotIn(sessionOf(state).lastRun(), Number(count), state.roa83File as string, earlier);
	},
);

Then(/^it returns 1 item with id "([^"]*)" and sample true$/, (state: State, id: string) => {
	expectSample(sessionOf(state).lastRun(), id);
});

// The source

function expectedSource(at: string, expires: string, lastModified: string, warning: string | null | undefined): ExpectedSource {
	return { at, expires, lastModified, warning: typeof warning === 'string' };
}

Then(
	/^each of them carries the source of the answer at (\S+), with expires "([^"]*)"(?:,| and) lastModified "([^"]*)"( and the warning)?$/,
	(state: State, at: string, expires: string, lastModified: string, warning: string | null | undefined) => {
		const run = sessionOf(state).lastRun();
		expect(run.kind, 'the run is a poll').toBe('poll');
		expectSources(itemsOf(run), expectedSource(at, expires, lastModified, warning));
	},
);

Then(
	/^the item carries the source of the answer at (\S+), with expires "([^"]*)"(?:,| and) lastModified "([^"]*)"( and the warning)?$/,
	(state: State, at: string, expires: string, lastModified: string, warning: string | null | undefined) => {
		const run = sessionOf(state).lastRun();
		const found = itemsOf(run);
		expect(found.length, 'items').toBe(1);
		expectSource(found[0] as (typeof found)[number], expectedSource(at, expires, lastModified, warning));
	},
);
