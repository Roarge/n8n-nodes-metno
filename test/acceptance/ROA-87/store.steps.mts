// Step definitions for test/acceptance/ROA-87/store.feature (R-CA-11, R-CA-07, R-CA-08, R-OUT-10).
// See README.md in this directory. The node is run through the session of harness.mts. "MET
// answers with" sets the answer of the next run, and "the node runs" carries the run out at the
// clock of the scenario. A run that fails is recorded, and the steps after it read the outcome.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	expectIfModifiedSince,
	expectItems,
	expectRaisedNothing,
	expectRequests,
	expectStoredItems,
	noContentAnswer,
	notModifiedAnswer,
	recordedAnswer,
	WeatherSession,
	type NodeKind,
	type Responder,
	type Run,
} from './harness.mts';

// Real time a step may take.
const stepTimeoutMs = 30_000;

interface Roa87 {
	session?: WeatherSession;
	clock?: string;
	responder?: Responder;
}

interface State {
	roa87?: Roa87;
	config: { stepTimeout: number };
}

function stateOf(state: State): Roa87 {
	state.config.stepTimeout = stepTimeoutMs;
	state.roa87 ??= {};
	return state.roa87;
}

function lastRun(state: State): Run {
	const session = stateOf(state).session;
	expect(session, 'the scenario has a node').toBeDefined();
	return (session as WeatherSession).last();
}

// Given

Given(/^an? (Forecast|Weather Alert) node with an empty store$/, (state: State, kind: string) => {
	const session = new WeatherSession(kind as NodeKind);
	session.staticData = '{}';
	stateOf(state).session = session;
});

Given(/^the clock reads ([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)$/, (state: State, instant: string) => {
	stateOf(state).clock = instant;
});

Given(/^MET answers with the recorded response (test\/fixtures\/\S+\.json)$/, (state: State, path: string) => {
	stateOf(state).responder = recordedAnswer(path);
});

Given(/^MET answers with a (204|304)$/, (state: State, status: string) => {
	stateOf(state).responder = status === '204' ? noContentAnswer : notModifiedAnswer;
});

// When

When('the node runs', async (state: State) => {
	const roa87 = stateOf(state);
	expect(roa87.session, 'the scenario has a node').toBeDefined();
	expect(roa87.clock, 'the scenario has set the clock').toBeDefined();
	expect(roa87.responder, 'the scenario has given an answer').toBeDefined();
	await (roa87.session as WeatherSession).run(roa87.clock as string, roa87.responder as Responder);
});

// Then

Then('exactly one request is sent', (state: State) => {
	expectRequests(lastRun(state), 1);
});

Then(/^exactly one request is sent, with If-Modified-Since "([^"]*)"$/, (state: State, value: string) => {
	expectIfModifiedSince(lastRun(state), value);
});

Then('the run raises nothing', (state: State) => {
	expectRaisedNothing(lastRun(state));
});

Then('it gives no items', (state: State) => {
	expectItems(lastRun(state), 0);
});

Then(/^it gives (\d+) items$/, (state: State, count: string) => {
	expectItems(lastRun(state), Number(count));
});

Then(
	/^it gives (\d+) items, each with source\.fromStore true and source\.lastModified "([^"]*)"$/,
	(state: State, count: string, lastModified: string) => {
		expectStoredItems(lastRun(state), Number(count), lastModified);
	},
);
