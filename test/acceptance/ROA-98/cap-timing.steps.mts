// Step definitions for test/acceptance/ROA-98/cap-timing.feature (R-CA-01, R-CA-03, R-CA-05,
// R-CA-12, R-CA-13). See README.md in this directory. The node is run through the session of
// harness.mts. A run that a When step asks for is carried out by the next step: by "MET answers"
// with the answer it names, or by any other step with the recorded CAP file.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	AlertGetSession,
	expectAllSucceeded,
	expectInputError,
	expectNextAllowedAt,
	expectNoBodyFor,
	expectOneEntry,
	expectOneItemFromStore,
	expectOneRequestWithoutIfModifiedSince,
	expectRequests,
	firstId,
	firstUrl,
	idRange,
	recordedAnswer,
	scenarioTimeoutMs,
	storedBodies,
	type Responder,
	type Run,
} from './harness.mts';

const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
const capFile = 'ma-cap-first-alert';

// A run asked for and not yet carried out.
interface Prepared {
	ids: string[];
	at: string;
}

interface Roa98 {
	session: AlertGetSession;
	clock?: string;
	prepared?: Prepared;
}

interface State {
	roa98?: Roa98;
	config: { stepTimeout: number };
}

function stateOf(state: State): Roa98 {
	state.config.stepTimeout = scenarioTimeoutMs;
	state.roa98 ??= { session: new AlertGetSession() };
	return state.roa98;
}

// Carries out the run asked for, if any, with `responder`.
async function flush(roa98: Roa98, responder: Responder = recordedAnswer(capFile)): Promise<void> {
	const prepared = roa98.prepared;
	if (prepared !== undefined) {
		roa98.prepared = undefined;
		await roa98.session.run(prepared.ids, prepared.at, responder);
	}
}

async function prepare(roa98: Roa98, ids: string[], at: string): Promise<void> {
	await flush(roa98);
	roa98.prepared = { ids, at };
}

async function lastRun(roa98: Roa98): Promise<Run> {
	await flush(roa98);
	const run = roa98.session.runs.at(-1);
	expect(run, 'the node has run').toBeDefined();
	return run as Run;
}

async function answer(roa98: Roa98, recording: string): Promise<void> {
	expect(roa98.prepared, 'there is a run for MET to answer').toBeDefined();
	await flush(roa98, recordedAnswer(recording));
}

// Given

Given(new RegExp(`^the clock reads ${instant}$`), async (state: State, at: string) => {
	stateOf(state).clock = at;
});

Given('a Weather Alert Get node with an empty store', async (state: State) => {
	stateOf(state).session.staticData = '{}';
});

// When

When('it runs with the first id', async (state: State) => {
	const roa98 = stateOf(state);
	expect(roa98.clock, 'an earlier step set the clock').toBeDefined();
	await prepare(roa98, [firstId], roa98.clock as string);
});

When(new RegExp(`^it runs at ${instant} with the first id$`), async (state: State, at: string) => {
	await prepare(stateOf(state), [firstId], at);
});

When(
	new RegExp(`^it runs at ${instant} with ([0-9]+) input items, the ids ([0-9._]+) to ([0-9._]+)$`),
	async (state: State, at: string, count: string, first: string, last: string) => {
		await prepare(stateOf(state), idRange(Number(count), first, last), at);
	},
);

When(/^MET answers with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	await answer(stateOf(state), recording);
});

When(/^MET answers each request with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	await answer(stateOf(state), recording);
});

// Then

Then('exactly one request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 1);
});

Then('no request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 0);
});

Then('exactly one request is sent, with no If-Modified-Since header', async (state: State) => {
	expectOneRequestWithoutIfModifiedSince(await lastRun(stateOf(state)));
});

Then(/^the node's workflow static data holds one entry, for the URL "([^"]+)"$/, async (state: State, url: string) => {
	const roa98 = stateOf(state);
	await flush(roa98);
	expectOneEntry(roa98.session, url);
});

Then(new RegExp(`^the entry holds the next allowed time ${instant}$`), async (state: State, at: string) => {
	const roa98 = stateOf(state);
	await flush(roa98);
	const entries = roa98.session.entries();
	expect(entries.length, 'number of stored entries').toBe(1);
	expectNextAllowedAt(entries[0] as Record<string, unknown>, at);
});

Then(/^([0-9]+) requests have been sent and ([0-9]+) bodies are stored$/, async (state: State, requests: string, bodies: string) => {
	const roa98 = stateOf(state);
	await flush(roa98);
	expectAllSucceeded(roa98.session);
	expect(roa98.session.requestsSent(), 'requests sent in the scenario').toBe(Number(requests));
	expect(storedBodies(roa98.session), 'bodies in the store').toBe(Number(bodies));
});

Then('the entry of the first id holds no body', async (state: State) => {
	const roa98 = stateOf(state);
	await flush(roa98);
	expectNoBodyFor(roa98.session, firstUrl);
});

Then(/^the item fails with an input error whose message is "([^"]+)"$/, async (state: State, message: string) => {
	expectInputError(await lastRun(stateOf(state)), message);
});

Then('the node outputs one item whose source.fromStore is false', async (state: State) => {
	expectOneItemFromStore(await lastRun(stateOf(state)), false);
});
