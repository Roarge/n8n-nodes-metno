// Step definitions for test/acceptance/ROA-85/limits.feature (R-CA-08, R-CA-10, R-CA-12, R-CA-13).
// See README.md in this directory for what the tests rely on. The node is run through harness.mts.
// A run that a step asks for is carried out when the next step needs it, so that a following
// "MET answers" step can give the answer first.

import { Given, Then, When } from 'quickpickle';
import { expect } from 'vitest';
import {
	alertSettings,
	expectFromStore,
	expectInputError,
	expectNoRequest,
	expectOneConditionalRequest,
	expectRequests,
	forecastSettings,
	largeAnswer,
	latitudes,
	legacyStaticData,
	notModifiedAnswer,
	ordinaryAnswer,
	outputItems,
	recordedAnswer,
	Session,
	type Responder,
	type Run,
	type Settings,
} from './harness.mts';

const number = '(-?[0-9]+(?:\\.[0-9]+)?)';
const instant = '([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)';
// Real time a step may take. A run of 199 items does real work for each. The step that runs the
// node installs vitest's fake timers and removes them before it returns.
const stepTimeoutMs = 60_000;

interface Prepared {
	items: Settings[];
	at: string;
	responder: Responder;
}

interface Roa85 {
	session: Session;
	alertId?: string;
	prepared?: Prepared;
}

interface State {
	roa85?: Roa85;
	config: { stepTimeout: number };
}

function stateOf(state: State): Roa85 {
	state.config.stepTimeout = stepTimeoutMs;
	state.roa85 ??= { session: new Session() };
	return state.roa85;
}

// Carries out the run a step has asked for, if any.
async function flush(roa85: Roa85): Promise<void> {
	const prepared = roa85.prepared;
	if (prepared === undefined) {
		return;
	}
	roa85.prepared = undefined;
	await roa85.session.run(prepared.items, prepared.at, prepared.responder);
}

async function startRun(roa85: Roa85, items: Settings[], at: string): Promise<void> {
	await flush(roa85);
	roa85.prepared = { items, at, responder: ordinaryAnswer };
}

async function runNow(roa85: Roa85, items: Settings[], at: string, responder: Responder): Promise<void> {
	await flush(roa85);
	await roa85.session.run(items, at, responder);
}

async function lastRun(roa85: Roa85): Promise<Run> {
	await flush(roa85);
	const run = roa85.session.runs.at(-1);
	expect(run, 'the node has not run').toBeDefined();
	return run as Run;
}

// Every run so far resolved, and the scenario has sent `count` requests in all.
async function expectSetUp(roa85: Roa85, count: string): Promise<void> {
	await flush(roa85);
	for (const run of roa85.session.runs) {
		outputItems(run);
	}
	expect(roa85.session.requestCount(), 'requests sent in the scenario').toBe(Number(count));
}

// Given

Given('a Forecast node with an empty store', (state: State) => {
	stateOf(state).session = new Session();
});

Given('a MET Norway Weather node with an empty store', (state: State) => {
	stateOf(state).session = new Session();
});

Given('a Forecast node whose static data holds the three entries of the table', (state: State) => {
	stateOf(state).session = new Session(legacyStaticData());
});

// When: runs of the node

When(new RegExp(`^it runs at ${instant} (?:as a Forecast node )?with Latitude ${number}$`), async (state: State, at: string, latitude: string) => {
	await startRun(stateOf(state), [forecastSettings(latitude)], at);
});

When(
	new RegExp(`^it runs at ${instant} (?:as a Forecast node )?with (\\d+) input items, Latitude ${number} to ${number} in steps of ${number}$`),
	async (state: State, at: string, count: string, first: string, last: string, step: string) => {
		const items = latitudes(Number(count), first, last, step).map((latitude) => forecastSettings(latitude));
		await startRun(stateOf(state), items, at);
	},
);

When(
	new RegExp(
		`^it runs at ${instant} with (\\d+) input items, Latitude ${number} to ${number} in steps of ${number}, and MET answers each with a body of (600000) bytes$`,
	),
	async (state: State, at: string, count: string, first: string, last: string, step: string, size: string) => {
		const items = latitudes(Number(count), first, last, step).map((latitude) => forecastSettings(latitude));
		await runNow(stateOf(state), items, at, largeAnswer(Number(size)));
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a body of ([0-9]+) bytes$`),
	async (state: State, at: string, latitude: string, size: string) => {
		await runNow(stateOf(state), [forecastSettings(latitude)], at, largeAnswer(Number(size)));
	},
);

When(
	new RegExp(`^it runs at ${instant} with Latitude ${number} and MET answers with a 304$`),
	async (state: State, at: string, latitude: string) => {
		await runNow(stateOf(state), [forecastSettings(latitude)], at, notModifiedAnswer);
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the id "([^"]+)"$`),
	async (state: State, at: string, id: string) => {
		const roa85 = stateOf(state);
		roa85.alertId = id;
		await startRun(roa85, [alertSettings(id)], at);
	},
);

When(
	new RegExp(`^it runs at ${instant} with Resource "Weather Alert", Operation "Get" and the same id$`),
	async (state: State, at: string) => {
		const roa85 = stateOf(state);
		expect(roa85.alertId, 'an earlier step named the alert id').toBeDefined();
		await startRun(roa85, [alertSettings(roa85.alertId as string)], at);
	},
);

// When: answers to the run asked for in the step before

When(/^MET answers with the recorded response ([a-z0-9-]+)$/, async (state: State, recording: string) => {
	const roa85 = stateOf(state);
	expect(roa85.prepared, 'there is no run for MET to answer').toBeDefined();
	(roa85.prepared as Prepared).responder = recordedAnswer(recording);
	const run = await lastRun(roa85);
	expectRequests(run, 1);
	outputItems(run);
});

// Then: requests

Then(/^(\d+) requests have been sent and (\d+) bodies are stored$/, async (state: State, requests: string, bodies: string) => {
	const roa85 = stateOf(state);
	await expectSetUp(roa85, requests);
	expect((await roa85.session.storedBodies()).length, 'bodies in the store').toBe(Number(bodies));
});

Then(/^(\d+) requests have been sent$/, async (state: State, requests: string) => {
	await expectSetUp(stateOf(state), requests);
});

Then('no request is sent', async (state: State) => {
	expectNoRequest(await lastRun(stateOf(state)));
});

Then('one request is sent', async (state: State) => {
	expectRequests(await lastRun(stateOf(state)), 1);
});

Then(/^one request is sent, with If-Modified-Since "([^"]*)"$/, async (state: State, value: string) => {
	expectOneConditionalRequest(await lastRun(stateOf(state)), value);
});

// Then: outcome

Then("the item's source.fromStore is true", async (state: State) => {
	expectFromStore(await lastRun(stateOf(state)));
});

Then("no request is sent and the item's source.fromStore is true", async (state: State) => {
	const run = await lastRun(stateOf(state));
	expectNoRequest(run);
	expectFromStore(run);
});

Then(/^the item fails with an input error whose message is "([^"]*)"$/, async (state: State, message: string) => {
	expectInputError(await lastRun(stateOf(state)), message);
});
